/**
 * cordis.yml — the single configuration file for 2e3grams.
 *
 * Format: nested YAML, one section per concern, snake_case fields:
 *
 *   telegram:
 *     api_id: 1234567
 *     api_hash: "0123456789abcdef…"
 *
 * Every reader of the configuration — the bot, the `manage` CLI, the scripts
 * and the web panel — goes through this module, so the file is the one source
 * of truth. Every writer — the panel's Settings tab, `bun run manage` →
 * Configuration — goes through it too: a structured parse → modify →
 * serialize round-trip that keeps comments and key order intact, so programs
 * can edit the file without the string surgery a dotenv file demands.
 *
 * The web panel runs from web/ with its own cwd, so every function takes the
 * repo root explicitly (defaulting to the bot's cwd at the repo root).
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Document, Scalar, YAMLMap, isMap, isScalar, parseDocument } from "yaml";

/** Name of the file, following the cordis convention the harness uses. */
export const CONFIG_FILE_NAME = "cordis.yml";

/** A scalar a configuration field can hold (YAML gives us native types). */
export type ConfigValue = string | number | boolean;

/** Keys whose values must never be echoed in the clear. */
export const SENSITIVE_KEYS = new Set([
  "TG_API_ID",
  "TG_API_HASH",
  "TG_PHONE",
  "TG_PASSWRD",
  "AI_API_KEY",
  "AI_FAST_API_KEY",
  "ADMIN_PASSWORD",
]);

export interface ConfigField {
  /** Flat key the Zod schema, the panel and the CLI use, e.g. "TG_API_ID". */
  key: string;
  /** Field name inside its section, e.g. "api_id". */
  field: string;
  /** Optional teaching note rendered as a trailing comment in generated files. */
  note?: string;
}

export interface ConfigSection {
  /** YAML key of the section, e.g. "telegram". */
  name: string;
  /** One-line teaching comment rendered above the section in generated files. */
  comment: string;
  fields: ConfigField[];
}

/**
 * The sections and their layout — also the flat↔nested translation table.
 * Field names are spelled out (not derived by lowercasing) because the flat
 * keys carry section prefixes that must be dropped: AI_BASE_URL → ai.base_url,
 * RESEARCH_ENABLED → research.enabled.
 */
export const CONFIG_SECTIONS: readonly ConfigSection[] = [
  {
    name: "telegram",
    comment: "Telegram MTProto — credentials from https://my.telegram.org/apps.",
    fields: [
      { key: "TG_API_ID", field: "api_id" },
      { key: "TG_API_HASH", field: "api_hash", note: "32 hexadecimal characters" },
      {
        key: "TG_PHONE",
        field: "phone",
        note: "optional; pre-fills the phone prompt on first login",
      },
      {
        key: "TG_PASSWRD",
        field: "password",
        note: "optional 2FA password; empty = prompted at login",
      },
      { key: "SESSION_DIR", field: "session_dir", note: "teleproto rejects the name 'session'" },
    ],
  },
  {
    name: "ai",
    comment:
      "Intelligence — any OpenAI-compatible endpoint (OpenAI, DeepSeek, OpenRouter, vLLM, …).",
    fields: [
      { key: "AI_BASE_URL", field: "base_url" },
      { key: "AI_API_KEY", field: "api_key" },
      { key: "AI_MODEL", field: "model" },
      {
        key: "AI_FAST_BASE_URL",
        field: "fast_base_url",
        note: "defaults to the bundled chatjimmy proxy (bun run proxy)",
      },
      {
        key: "AI_FAST_API_KEY",
        field: "fast_api_key",
        note: "ignored by the bundled proxy unless proxy.api_key is set",
      },
      { key: "AI_MODEL_FAST", field: "fast_model", note: "cheap model for the research loop" },
    ],
  },
  {
    name: "identity",
    comment: "Reply identity — footer appended to every reply; empty removes it.",
    fields: [{ key: "REPLY_SIGNATURE", field: "reply_signature" }],
  },
  {
    name: "guardrails",
    comment: "Rate, timing and the listener pause — per watched group unless noted.",
    fields: [
      { key: "MAX_REPLIES_PER_HOUR", field: "max_replies_per_hour" },
      { key: "MAX_REPLIES_PER_DAY", field: "max_replies_per_day" },
      { key: "MIN_DELAY_MS", field: "min_delay_ms" },
      { key: "MAX_DELAY_MS", field: "max_delay_ms" },
      { key: "COOLDOWN_AFTER_SEND_MS", field: "cooldown_after_send_ms" },
      {
        key: "LISTENER_PAUSE_MS",
        field: "listener_pause_ms",
        note: "global; clamped to 20s ↔ 6min",
      },
    ],
  },
  {
    name: "research",
    comment: "Web research — keyless DuckDuckGo grounding of stale claims.",
    fields: [
      { key: "RESEARCH_ENABLED", field: "enabled" },
      { key: "RESEARCH_MAX_STEPS", field: "max_steps" },
      { key: "RESEARCH_MAX_QUERIES", field: "max_queries" },
      { key: "RESEARCH_MAX_READS", field: "max_reads" },
      { key: "RESEARCH_TIMEOUT_MS", field: "timeout_ms" },
      { key: "RESEARCH_NOTE_FRESH_MS", field: "note_fresh_ms" },
    ],
  },
  {
    name: "system",
    comment: "Storage, logging and panel access.",
    fields: [
      { key: "DB_PATH", field: "db_path" },
      { key: "LOG_LEVEL", field: "log_level" },
      { key: "LOG_FILE", field: "log_file", note: "log mirror the panel tails; empty disables it" },
      {
        key: "ADMIN_PASSWORD",
        field: "admin_password",
        note: "control-panel login; empty = open panel (localhost only)",
      },
      { key: "PANEL_AUDIT_FILE", field: "panel_audit_file" },
    ],
  },
];

const FIELD_BY_KEY = new Map<string, ConfigField>(
  CONFIG_SECTIONS.flatMap((section) => section.fields.map((field) => [field.key, field])),
);
const SECTION_BY_KEY = new Map<string, ConfigSection>(
  CONFIG_SECTIONS.flatMap((section) => section.fields.map((field) => [field.key, section])),
);
const SECTION_BY_NAME = new Map(CONFIG_SECTIONS.map((section) => [section.name, section]));

/** The section a flat key belongs to, if any. */
export function sectionOfKey(key: string): ConfigSection | undefined {
  return SECTION_BY_KEY.get(key);
}

/**
 * Accepts either spelling — the flat key the schema and the panel use
 * ("AI_API_KEY"), or the dotted path the file uses ("ai.api_key") — and
 * returns the flat key, or null when it matches nothing.
 */
export function normalizeConfigKey(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const dotted = /^([a-z][a-z0-9]*)\.([a-z_][a-z0-9_]*)$/.exec(trimmed.toLowerCase());
  if (dotted) {
    const section = SECTION_BY_NAME.get(dotted[1]!);
    const field = section?.fields.find((f) => f.field === dotted[2]);
    return field?.key ?? null;
  }
  return FIELD_BY_KEY.has(trimmed.toUpperCase()) ? trimmed.toUpperCase() : null;
}

/**
 * The optional proxy section configures the bundled chatjimmy proxy
 * (scripts/proxy.ts): field name → environment variable the vendored server
 * reads. Keeping the mapping here lets the legacy .env migration carry proxy
 * knobs over instead of dropping them.
 */
export const PROXY_FIELDS: Record<string, string> = {
  host: "HOST",
  port: "PORT",
  api_key: "PROXY_API_KEY",
  top_k: "CHATJIMMY_TOP_K",
  system_prompt: "CHATJIMMY_SYSTEM_PROMPT",
  models_cache_ttl_ms: "MODELS_CACHE_TTL_MS",
  request_timeout_ms: "REQUEST_TIMEOUT_MS",
  max_body_bytes: "MAX_BODY_BYTES",
  upstream_base_url: "UPSTREAM_BASE_URL",
  upstream_models_path: "UPSTREAM_MODELS_PATH",
  upstream_chat_path: "UPSTREAM_CHAT_PATH",
};

/** Where the configuration file lives — the repo root of the running process. */
export function configFilePath(root = process.cwd()): string {
  return join(root, CONFIG_FILE_NAME);
}

/**
 * Parses the file. Fails closed on YAML errors — returning an empty record
 * instead would silently degrade the panel into its unauthenticated dev mode
 * (an empty ADMIN_PASSWORD means "no access control"), so a broken file must
 * be loud. Returns null only when no file exists yet.
 */
function loadDocument(root: string): Document | null {
  const path = configFilePath(root);
  if (!existsSync(path)) return null;
  const doc = parseDocument(readFileSync(path, "utf8"));
  if (doc.errors.length > 0) {
    throw new Error(
      `${CONFIG_FILE_NAME} at ${path} is not valid YAML: ${doc.errors[0]?.message ?? "unknown parse error"}`,
    );
  }
  return doc;
}

/** A scalar node's value; null (an empty `key:` line) becomes "" like dotenv. */
function scalarValue(node: unknown): ConfigValue {
  if (node === null || node === undefined) return "";
  // A Scalar node holds the JS value — unwrap it first.
  if (isScalar(node)) {
    const value = node.value;
    if (value === null || value === undefined) return "";
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      return value;
    }
    return String(value);
  }
  if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") {
    return node;
  }
  // A nested structure is invalid config — stringified so Zod can name it.
  return String(node);
}

/** Reads one section as a flat record of its field names → values. */
function sectionRecord(node: YAMLMap): Record<string, ConfigValue> {
  const out: Record<string, ConfigValue> = {};
  for (const pair of node.items) {
    if (!isScalar(pair.key)) continue; // exotic keys are not configuration
    out[String(pair.key.value)] = scalarValue(pair.value);
  }
  return out;
}

/**
 * Reads cordis.yml into the flat record of schema keys the bot and the panel
 * work with: { telegram: { api_id: 123 } } → { TG_API_ID: 123 }. Missing file
 * or missing sections simply yield fewer keys; YAML errors throw.
 */
export function readConfigFile(root = process.cwd()): Record<string, ConfigValue> {
  const doc = loadDocument(root);
  if (doc === null || !isMap(doc.contents)) return {};
  const rootMap = doc.contents;
  const out: Record<string, ConfigValue> = {};
  for (const section of CONFIG_SECTIONS) {
    const node = rootMap.get(section.name);
    if (!isMap(node)) continue;
    const record = sectionRecord(node);
    for (const field of section.fields) {
      if (field.field in record) out[field.key] = record[field.field]!;
    }
  }
  return out;
}

/** Reads an arbitrary section (e.g. "proxy") as a flat record; {} when missing. */
export function readConfigSection(name: string, root = process.cwd()): Record<string, ConfigValue> {
  const doc = loadDocument(root);
  if (doc === null || !isMap(doc.contents)) return {};
  const node = doc.contents.get(name);
  return isMap(node) ? sectionRecord(node) : {};
}

/** Writes atomically so a crash mid-write cannot truncate the configuration. */
function writeAtomic(path: string, text: string): void {
  const tmp = join(dirname(path), `.${CONFIG_FILE_NAME}.tmp`);
  // 0o600: the file holds credentials, like the .env it replaces.
  writeFileSync(tmp, `${text}\n`, { mode: 0o600 });
  renameSync(tmp, path);
}

/** Fetches a section map, creating it (with its teaching comment) when missing. */
function ensureSection(rootMap: YAMLMap, section: ConfigSection): YAMLMap {
  const node = rootMap.get(section.name);
  if (isMap(node)) return node;
  const created = new YAMLMap();
  created.commentBefore = ` ${section.comment}`;
  rootMap.set(section.name, created);
  return created;
}

/**
 * Merges updates into cordis.yml: the file is parsed, the fields are set in
 * place, and everything else — comments, key order, unrelated sections —
 * survives untouched. Values must already be native (number/boolean where the
 * schema wants them); see src/config.ts → nativeConfigValue for the converter.
 * Throws on unknown keys so no writer can smuggle a field the schema ignores.
 */
export function writeConfigFile(updates: Record<string, ConfigValue>, root = process.cwd()): void {
  const path = configFilePath(root);
  const doc = existsSync(path) ? (loadDocument(root) ?? new Document()) : new Document();
  const rootMap = isMap(doc.contents) ? doc.contents : new YAMLMap();
  doc.contents = rootMap;
  for (const [key, value] of Object.entries(updates)) {
    const field = FIELD_BY_KEY.get(key);
    const section = SECTION_BY_KEY.get(key);
    if (field === undefined || section === undefined) {
      throw new Error(`unknown configuration key: ${key} — not a field of cordis.yml`);
    }
    ensureSection(rootMap, section).set(field.field, value);
  }
  writeAtomic(path, doc.toString({ lineWidth: 0 }));
}

/**
 * Writes a complete fresh file in the canonical layout — header, section
 * comments, teaching notes — used by the legacy .env migration. Only keys
 * actually present are written; the schema's defaults cover the rest.
 * `extraSections` carries sections beyond the known six (e.g. proxy).
 */
export function writeFullConfig(
  values: Record<string, ConfigValue>,
  extraSections: Record<string, Record<string, ConfigValue>> = {},
  root = process.cwd(),
): void {
  const doc = new Document();
  doc.commentBefore = [
    " 2e3grams configuration (cordis.yml)",
    "",
    " The single source of settings for the bot, the control panel and the CLI.",
    " Edit it with `bun run manage` (Configuration), the panel's Settings tab,",
    " or a text editor — all three are validated by the same Zod schema the bot",
    " boots with, and the bot applies changes at its next start.",
    " See README.md → Configuration for the full field reference.",
  ].join("\n");
  const rootMap = new YAMLMap();
  doc.contents = rootMap;
  for (const section of CONFIG_SECTIONS) {
    const present = section.fields.filter((field) => field.key in values);
    if (present.length === 0) continue;
    const map = new YAMLMap();
    map.commentBefore = ` ${section.comment}`;
    for (const field of present) {
      const node = new Scalar(values[field.key] as ConfigValue);
      if (field.note) node.comment = ` ${field.note}`;
      map.set(field.field, node);
    }
    rootMap.set(section.name, map);
  }
  for (const [name, fields] of Object.entries(extraSections)) {
    const map = new YAMLMap();
    map.commentBefore = ` Carried over from the legacy .env — no schema checks here`;
    for (const [field, value] of Object.entries(fields)) map.set(field, value);
    rootMap.set(name, map);
  }
  writeAtomic(configFilePath(root), doc.toString({ lineWidth: 0 }));
}

/**
 * Parses dotenv text (KEY=VALUE, # comments ignored) — the legacy format,
 * used only by the one-time migration in src/config.ts.
 */
export function parseDotEnvText(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    if (/^\s*#/.test(line)) continue;
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) out[m[1]!] = m[2]!;
  }
  return out;
}
