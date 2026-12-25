import { z } from "zod";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import {
  CONFIG_FILE_NAME,
  PROXY_FIELDS,
  type ConfigValue,
  configFilePath,
  parseDotEnvText,
  readConfigFile,
  sectionOfKey,
  writeFullConfig,
} from "./configfile.ts";

const logLevelSchema = z.enum(["debug", "info", "warn", "error"]);

/**
 * The bundled chatjimmy OpenAI proxy (chatjimmy-ai-openai-proxy/, a fork of
 * sherman-yang/chatjimmy-ai-openai-proxy) exposes chatjimmy.ai through plain
 * OpenAI endpoints. It binds here by default — localhost only, one port above
 * the control panel's :3000 — and serves the fast model out of the box.
 * scripts/proxy.ts reads these so there is one place to change them.
 */
export const CHATJIMMY_PROXY_HOST = "127.0.0.1";
export const CHATJIMMY_PROXY_PORT = 3001;
export const CHATJIMMY_PROXY_BASE_URL = `http://${CHATJIMMY_PROXY_HOST}:${CHATJIMMY_PROXY_PORT}/v1`;
/** Model the proxy falls back to when a request names none (see its README). */
export const CHATJIMMY_DEFAULT_MODEL = "llama3.1-8B";

/**
 * Full configuration required to run the 2e3grams service. Values live in
 * cordis.yml (see src/configfile.ts); YAML hands us native types, so the
 * schema accepts booleans where a dotenv file only had "true"/"false".
 */
export const appConfigSchema = z.object({
  // Telegram MTProto — create an app at https://my.telegram.org/apps
  TG_API_ID: z.coerce.number().int().positive(),
  TG_API_HASH: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{32}$/, "must be 32 hexadecimal characters"),
  TG_PHONE: z.string().trim().default(""),
  // Optional: 2FA password — used non-interactively on first login.
  TG_PASSWRD: z.string().default(""),
  // teleproto rejects the session name "session", so default to something else.
  SESSION_DIR: z
    .string()
    .trim()
    .refine((name) => name !== "session", {
      message: "teleproto rejects the session name 'session' — pick a different session_dir",
    })
    .default("tg-session"),

  // Storage
  DB_PATH: z.string().trim().default("data/2e3grams.sqlite"),

  // Intelligence — any OpenAI-compatible endpoint (OpenAI, DeepSeek, OpenRouter, vLLM, ...)
  AI_BASE_URL: z.url(),
  AI_API_KEY: z.string().min(1),
  AI_MODEL: z.string().trim().min(1),
  // Fast track: the cheap model for the research loop. Defaults to the bundled
  // chatjimmy proxy's chat completions — free, fast, no key needed (the proxy
  // ignores the bearer token unless its own api_key is set). Point
  // fast_base_url at base_url to keep both models on the primary endpoint.
  AI_FAST_BASE_URL: z.url().default(CHATJIMMY_PROXY_BASE_URL),
  AI_FAST_API_KEY: z.string().trim().min(1).default("chatjimmy"),
  AI_MODEL_FAST: z.string().trim().min(1).default(CHATJIMMY_DEFAULT_MODEL),

  // Identity: monospace footer appended to every reply the account posts in a
  // group. Empty string removes the attribution.
  REPLY_SIGNATURE: z.string().trim().default("AI response by eli_aibot"),

  // Guardrails (per watched group)
  MAX_REPLIES_PER_HOUR: z.coerce.number().int().positive().default(4),
  MAX_REPLIES_PER_DAY: z.coerce.number().int().positive().default(20),
  MIN_DELAY_MS: z.coerce.number().int().nonnegative().default(5_000),
  MAX_DELAY_MS: z.coerce.number().int().nonnegative().default(30_000),
  COOLDOWN_AFTER_SEND_MS: z.coerce.number().int().nonnegative().default(120_000),

  // Listener pause: arming on any incoming message makes the listener go quiet
  // for this long — every later arrival, in every group, is dropped — so
  // Telegram redeliveries of one update are absorbed instead of answered five
  // times. Work already in flight keeps running. Clamped to [20s, 6min], so the
  // bot always resumes on its own. See src/engine/pause.ts.
  LISTENER_PAUSE_MS: z.coerce.number().int().nonnegative().default(60_000),

  // Thinking & web research (see src/research/)
  // Triage gates research to messages that state factual claims which could
  // have gone stale — sports, news, prices, statuses — and skips banter.
  RESEARCH_ENABLED: flag(),
  // Per engaged message: bounded so research never starves the reply pipeline.
  RESEARCH_MAX_STEPS: z.coerce.number().int().positive().default(3),
  RESEARCH_MAX_QUERIES: z.coerce.number().int().positive().default(3),
  RESEARCH_MAX_READS: z.coerce.number().int().positive().default(2),
  RESEARCH_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  // How long a verified fact stays reusable by the same group before a re-check.
  RESEARCH_NOTE_FRESH_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(6 * 60 * 60 * 1000),

  // Optional: mirror every log line into a file (relative to the repo root).
  // The web panel tails this to show what the service is doing.
  LOG_FILE: z.string().trim().default("data/logs/2e3grams.log"),

  LOG_LEVEL: logLevelSchema.default("info"),
});

export type AppConfig = z.infer<typeof appConfigSchema>;

/** Lightweight configuration for the `manage` CLI (no Telegram/AI needed). */
export const dbConfigSchema = z.object({
  DB_PATH: z.string().trim().default("data/2e3grams.sqlite"),
  LOG_LEVEL: logLevelSchema.default("info"),
  LOG_FILE: z.string().trim().default(""),
});

export type DbConfig = z.infer<typeof dbConfigSchema>;

type ConfigSource = Record<string, unknown>;

const APP_SCHEMA_SHAPE = appConfigSchema.shape as unknown as Record<string, z.ZodTypeAny>;

/**
 * cordis.yml booleans are real booleans, and `z.coerce.boolean()` would turn
 * "false" into `true` — so accept both YAML booleans and the usual truthy
 * string spellings explicitly.
 */
function flag() {
  return z
    .union([z.boolean(), z.string().trim().toLowerCase()])
    .default("true")
    .transform((value) => value === true || value === "true" || value === "1" || value === "yes");
}

function describeIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("\n");
}

function configFileMissing(): string {
  return `Missing or invalid configuration — fill in ${CONFIG_FILE_NAME} (\`bun run manage\` → Configuration, or see README.md → Configuration):`;
}

/** Reads cordis.yml with the process environment layered on top of it. */
function fromFile(): ConfigSource {
  migrateLegacyDotEnv();
  return { ...readConfigFile(), ...process.env };
}

/**
 * The legacy .env → cordis.yml migration, run once from every entry point.
 *
 * When cordis.yml does not exist yet but .env does, every value is cloned into
 * a fresh cordis.yml (native types where the schema asks for them, proxy knobs
 * moved into their own section, leftovers kept in `extra`) and both dotenv
 * files are purged — the YAML file is the only source from then on. A no-op
 * once cordis.yml exists, so calling it defensively is always safe.
 */
export function migrateLegacyDotEnv(root = process.cwd()): boolean {
  if (existsSync(configFilePath(root))) return false;
  const envPath = join(root, ".env");
  if (!existsSync(envPath)) return false;

  const flat = parseDotEnvText(readFileSync(envPath, "utf8"));
  const values: Record<string, ConfigValue> = {};
  const proxy: Record<string, ConfigValue> = {};
  const extra: Record<string, ConfigValue> = {};
  const proxyByEnv = new Map(Object.entries(PROXY_FIELDS).map(([field, env]) => [env, field]));
  for (const [key, value] of Object.entries(flat)) {
    if (sectionOfKey(key) !== undefined) {
      values[key] = nativeConfigValue(key, value);
    } else {
      const proxyField = proxyByEnv.get(key);
      if (proxyField !== undefined) proxy[proxyField] = value;
      else extra[key] = value;
    }
  }
  const extraSections: Record<string, Record<string, ConfigValue>> = {};
  if (Object.keys(proxy).length > 0) extraSections.proxy = proxy;
  if (Object.keys(extra).length > 0) extraSections.extra = extra;
  writeFullConfig(values, extraSections, root);

  unlinkSync(envPath);
  const example = join(root, ".env.example");
  if (existsSync(example)) unlinkSync(example);
  console.log(
    `[config] migrated .env → ${CONFIG_FILE_NAME} at ${configFilePath(root)}; the dotenv files are gone`,
  );
  return true;
}

/**
 * Converts a string from a UI or CLI into the native YAML type its schema
 * field expects — `4` → 4, `true` → true — so cordis.yml stays readable and
 * typographically honest. Anything else passes through as a string; keys the
 * schema does not know (ADMIN_PASSWORD, proxy fields) stay strings.
 */
export function nativeConfigValue(key: string, value: string): ConfigValue {
  const field = APP_SCHEMA_SHAPE[key];
  if (field === undefined) return value;
  const parsed = field.safeParse(value);
  if (parsed.success && (typeof parsed.data === "number" || typeof parsed.data === "boolean")) {
    return parsed.data;
  }
  return value;
}

/** Field-level check used by the CLI: null when the value passes, else the message. */
export function validateConfigField(key: string, value: string): string | null {
  const field = APP_SCHEMA_SHAPE[key];
  if (field === undefined) return null;
  const parsed = field.safeParse(value);
  if (parsed.success) return null;
  return parsed.error.issues[0]?.message ?? "invalid value";
}

/** Loads and strictly validates the full service configuration. */
export function loadAppConfig(source?: ConfigSource): AppConfig {
  const values = source ?? fromFile();
  const parsed = appConfigSchema.safeParse(values);
  if (!parsed.success) {
    throw new Error(`${configFileMissing()}\n${describeIssues(parsed.error)}`);
  }
  return parsed.data;
}

/** Loads just what the `manage` CLI needs. */
export function loadDbConfig(source?: ConfigSource): DbConfig {
  const values = source ?? fromFile();
  const parsed = dbConfigSchema.safeParse(values);
  if (!parsed.success) {
    throw new Error(`${configFileMissing()}\n${describeIssues(parsed.error)}`);
  }
  return parsed.data;
}
