/**
 * The settings registry: every knob the bot exposes, categorised, with the
 * metadata the front page needs to render and edit it. Values are validated
 * against the shared Zod schema in ../../src/config.ts before they are
 * written to cordis.yml.
 *
 * Defaults must stay in sync with src/config.ts — they are shown in the table's
 * "default" column and casing/limits mirror the schema.
 */

export type Kind = "int" | "ms" | "flag" | "text" | "secret" | "url" | "enum";

export interface Knob {
  key: string;
  label: string;
  kind: Kind;
  category: CategoryId;
  description: string;
  unit?: string;
  /** shown when the env value is empty */
  default: string;
  sensitive?: boolean;
  note?: string;
  enumValues?: string[];
  min?: number;
  max?: number;
  step?: number;
}

export type CategoryId =
  "connection" | "intelligence" | "identity" | "rate" | "pause" | "research" | "system";

export interface Category {
  id: CategoryId;
  label: string;
  group: "Telegram" | "Brain" | "Voice" | "Behaviour" | "Machine";
}

export const CATEGORIES: Category[] = [
  { id: "connection", label: "Connection", group: "Telegram" },
  { id: "intelligence", label: "Intelligence", group: "Brain" },
  { id: "identity", label: "Reply identity", group: "Voice" },
  { id: "rate", label: "Rate & timing", group: "Behaviour" },
  { id: "pause", label: "Listener pause", group: "Behaviour" },
  { id: "research", label: "Web research", group: "Behaviour" },
  { id: "system", label: "System", group: "Machine" },
];

export const KNOBS: Knob[] = [
  // ── Connection ────────────────────────────────────────────────────────────
  {
    key: "TG_API_ID",
    label: "Telegram api id",
    kind: "int",
    category: "connection",
    description: "App id from my.telegram.org/apps — identifies the app, not the account.",
    default: "",
    sensitive: true,
  },
  {
    key: "TG_API_HASH",
    label: "Telegram api hash",
    kind: "secret",
    category: "connection",
    description: "App hash from my.telegram.org/apps. 32 hexadecimal characters.",
    default: "",
    sensitive: true,
  },
  {
    key: "TG_PHONE",
    label: "Phone number",
    kind: "text",
    category: "connection",
    description: "Pre-fills the phone-number prompt on first login.",
    default: "",
    sensitive: true,
  },
  {
    key: "TG_PASSWRD",
    label: "2FA password",
    kind: "secret",
    category: "connection",
    description: "Skips the interactive 2FA prompt. Empty = prompted at login.",
    default: "",
    sensitive: true,
  },
  {
    key: "SESSION_DIR",
    label: "Session directory",
    kind: "text",
    category: "connection",
    description: "Where the MTProto auth key is persisted. Cannot be named “session”.",
    default: "tg-session",
  },

  // ── Intelligence ──────────────────────────────────────────────────────────
  {
    key: "AI_BASE_URL",
    label: "Endpoint base url",
    kind: "url",
    category: "intelligence",
    description: "Any OpenAI-compatible endpoint — OpenAI, DeepSeek, OpenRouter, vLLM, Ollama…",
    default: "https://api.openai.com/v1",
  },
  {
    key: "AI_API_KEY",
    label: "Endpoint api key",
    kind: "secret",
    category: "intelligence",
    description: "Bearer token for the endpoint above.",
    default: "",
    sensitive: true,
  },
  {
    key: "AI_MODEL",
    label: "Primary model",
    kind: "text",
    category: "intelligence",
    description: "Composes the messages the account posts.",
    default: "gpt-4.1-mini",
  },
  {
    key: "AI_FAST_BASE_URL",
    label: "Fast endpoint base url",
    kind: "url",
    category: "intelligence",
    description:
      "OpenAI-compatible endpoint for the fast model. Defaults to the chatjimmy proxy bundled with this repo (bun run proxy).",
    default: "http://127.0.0.1:3001/v1",
  },
  {
    key: "AI_FAST_API_KEY",
    label: "Fast endpoint api key",
    kind: "secret",
    category: "intelligence",
    description:
      "Bearer token for the fast endpoint. Ignored by the bundled proxy unless its PROXY_API_KEY is set.",
    default: "chatjimmy",
    sensitive: true,
  },
  {
    key: "AI_MODEL_FAST",
    label: "Fast model",
    kind: "text",
    category: "intelligence",
    description: "Cheap model for the research loop. Default runs on the bundled chatjimmy proxy.",
    default: "llama3.1-8B",
  },

  // ── Reply identity ────────────────────────────────────────────────────────
  {
    key: "REPLY_SIGNATURE",
    label: "Reply signature",
    kind: "text",
    category: "identity",
    description:
      "Footer on every reply: italic lead-in, monospace last token, blank line above (added at send time, never by the model). Empty disables it.",
    default: "AI response by eli_aibot",
  },

  // ── Rate & timing ─────────────────────────────────────────────────────────
  {
    key: "MAX_REPLIES_PER_HOUR",
    label: "Hourly cap",
    kind: "int",
    category: "rate",
    unit: "actions / hour",
    description: "Max counted actions per watched group per hour.",
    default: "4",
    min: 1,
    step: 1,
  },
  {
    key: "MAX_REPLIES_PER_DAY",
    label: "Daily cap",
    kind: "int",
    category: "rate",
    unit: "actions / day",
    description: "Max counted actions per watched group per day.",
    default: "20",
    min: 1,
    step: 1,
  },
  {
    key: "MIN_DELAY_MS",
    label: "Minimum delay",
    kind: "ms",
    category: "rate",
    description: "Floor of the random human-like wait before acting.",
    default: "5000",
    min: 0,
    step: 1000,
  },
  {
    key: "MAX_DELAY_MS",
    label: "Maximum delay",
    kind: "ms",
    category: "rate",
    description: "Ceiling of the random human-like wait before acting.",
    default: "30000",
    min: 0,
    step: 1000,
  },
  {
    key: "COOLDOWN_AFTER_SEND_MS",
    label: "Cooldown after send",
    kind: "ms",
    category: "rate",
    description: "Silence imposed on the group after each counted action.",
    default: "120000",
    min: 0,
    step: 1000,
  },

  // ── Listener pause ────────────────────────────────────────────────────────
  {
    key: "LISTENER_PAUSE_MS",
    label: "Pause window",
    kind: "ms",
    category: "pause",
    description:
      "After any incoming message the listener goes quiet globally — later arrivals are dropped, so a redelivered update is never answered twice. Work in flight keeps running.",
    default: "60000",
    min: 20000,
    max: 360000,
    step: 5000,
    note: "Clamped to 20s ↔ 6:00 — always resumes by the clock alone.",
  },

  // ── Web research ──────────────────────────────────────────────────────────
  {
    key: "RESEARCH_ENABLED",
    label: "Research enabled",
    kind: "flag",
    category: "research",
    description:
      "Verify stale claims against the live web before the reply lands (keyless: DuckDuckGo HTML + plain fetch).",
    default: "true",
  },
  {
    key: "RESEARCH_MAX_STEPS",
    label: "Loop steps",
    kind: "int",
    category: "research",
    unit: "steps / message",
    description: "ReAct loop iterations allowed per claim-bearing message.",
    default: "3",
    min: 1,
    step: 1,
  },
  {
    key: "RESEARCH_MAX_QUERIES",
    label: "Search queries",
    kind: "int",
    category: "research",
    unit: "queries / message",
    description: "Web searches allowed per message, across all steps.",
    default: "3",
    min: 1,
    step: 1,
  },
  {
    key: "RESEARCH_MAX_READS",
    label: "Page reads",
    kind: "int",
    category: "research",
    unit: "reads / message",
    description: "Pages opened per message, across all steps.",
    default: "2",
    min: 1,
    step: 1,
  },
  {
    key: "RESEARCH_TIMEOUT_MS",
    label: "Deadline",
    kind: "ms",
    category: "research",
    description: "Hard wall-clock budget for the whole research run.",
    default: "30000",
    min: 1000,
    step: 1000,
  },
  {
    key: "RESEARCH_NOTE_FRESH_MS",
    label: "Note freshness",
    kind: "ms",
    category: "research",
    description: "How long a verified fact stays reusable by the same group before a re-check.",
    default: "21600000",
    min: 1000,
    step: 60000,
  },

  // ── System ────────────────────────────────────────────────────────────────
  {
    key: "DB_PATH",
    label: "Database path",
    kind: "text",
    category: "system",
    description: "SQLite file for groups, products, memory, the action log and research notes.",
    default: "data/2e3grams.sqlite",
  },
  {
    key: "LOG_LEVEL",
    label: "Log level",
    kind: "enum",
    category: "system",
    enumValues: ["debug", "info", "warn", "error"],
    description: "debug prints every unwatched chat id — that is how chat ids are discovered.",
    default: "info",
  },
  {
    key: "LOG_FILE",
    label: "Log file",
    kind: "text",
    category: "system",
    description:
      "When set, every log line is also appended here (relative to the repo). This is what the wires rail reads.",
    default: "data/logs/2e3grams.log",
  },
];

/**
 * Behaviour baked into the source — read-only by design. Wired here so the
 * panel is a complete picture of everything the bot does.
 */
export interface MachineConstant {
  name: string;
  value: string;
  source: string;
  description: string;
}

export const MACHINE_CONSTANTS: MachineConstant[] = [
  {
    name: "structured output",
    value: "strict → lenient",
    source: "src/ai/structured.ts:6–22",
    description:
      "Planner and research decisions ask for native JSON first; endpoints that ignore JSON mode are retried as plain text with the shape in the prompt, then parsed tolerantly.",
  },
  {
    name: "chatjimmy proxy",
    value: "127.0.0.1:3001",
    source: "scripts/proxy.ts:19–20",
    description:
      "The bundled OpenAI proxy the fast model talks to by default (AI_FAST_BASE_URL). Started by start:all or bun run proxy.",
  },
  {
    name: "HISTORY_LIMIT",
    value: "20",
    source: "src/engine/pipeline.ts:16",
    description: "Messages of group history sent to the planner.",
  },
  {
    name: "pause clamp",
    value: "20s ↔ 6:00",
    source: "src/engine/pause.ts:20–22",
    description: "Whatever LISTENER_PAUSE_MS asks for, the window is clamped.",
  },
  {
    name: "planner temperature",
    value: "0.2",
    source: "src/ai/brain.ts:72",
    description: "Low temperature for deterministic structured plans.",
  },
  {
    name: "research temperature",
    value: "0.3",
    source: "src/research/loop.ts:253",
    description: "The loop's per-step model call.",
  },
  {
    name: "focus claims max",
    value: "4",
    source: "src/ai/brain.ts:37",
    description: "Claims per message the planner may flag for verification.",
  },
  {
    name: "MAX_BULLETS",
    value: "6",
    source: "src/research/loop.ts:68",
    description: "Verification bullets the loop may write.",
  },
  {
    name: "RESULTS_PER_QUERY",
    value: "5",
    source: "src/research/loop.ts:69",
    description: "Search results folded into one note.",
  },
  {
    name: "fetch timeout",
    value: "12s",
    source: "src/research/tools.ts:27",
    description: "Per HTTP request for search and page reads.",
  },
  {
    name: "snippet / page caps",
    value: "400 / 3500 chars",
    source: "src/research/tools.ts:28–29",
    description: "Truncation so prompts stay compact.",
  },
  {
    name: "title cap",
    value: "120 chars",
    source: "src/research/tools.ts:30",
    description: "Search-result title truncation.",
  },
  {
    name: "transcript window",
    value: "8 messages",
    source: "src/research/loop.ts:133",
    description: "Recent context the loop sees per step.",
  },
  {
    name: "connectionRetries",
    value: "5",
    source: "src/telegram/client.ts:21",
    description: "MTProto reconnection attempts.",
  },
  {
    name: "flood-wait retry",
    value: "once",
    source: "src/engine/pipeline.ts:30–47",
    description: "A send retries once after a FloodWait, then gives up for the message.",
  },
  {
    name: "sqlite pragmas",
    value: "WAL, foreign_keys=ON",
    source: "src/db/client.ts:15–16",
    description: "Journal mode enabling concurrent readers (this panel included).",
  },
  {
    name: "persona trim",
    value: "600 chars",
    source: "src/ai/persona.ts:32",
    description: "Research note trimming inside the grounding prompt.",
  },
];

export const SENSITIVE_KEYS = new Set(KNOBS.filter((k) => k.sensitive).map((k) => k.key));
