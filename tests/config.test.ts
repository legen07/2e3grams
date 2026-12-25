import { test, expect, beforeEach, afterEach } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CONFIG_FILE_NAME,
  PROXY_FIELDS,
  readConfigFile,
  readConfigSection,
  writeConfigFile,
  writeFullConfig,
  normalizeConfigKey,
  parseDotEnvText,
  configFilePath,
} from "../src/configfile.ts";
import {
  loadAppConfig,
  loadDbConfig,
  migrateLegacyDotEnv,
  nativeConfigValue,
  validateConfigField,
} from "../src/config.ts";

let dir = "";

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "2e3-cfg-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const configPath = () => configFilePath(dir);

/** Minimal valid values — everything else falls back to its schema default. */
function minimalValues() {
  return {
    TG_API_ID: 1234567,
    TG_API_HASH: "0123456789abcdef0123456789abcdef",
    AI_BASE_URL: "https://api.openai.com/v1",
    AI_API_KEY: "sk-test",
    AI_MODEL: "gpt-4.1-mini",
  };
}

// ── reading ────────────────────────────────────────────────────────────────

test("a missing file reads as empty", () => {
  expect(readConfigFile(dir)).toEqual({});
});

test("reads nested sections into flat schema keys with native types", () => {
  writeFullConfig({ ...minimalValues(), RESEARCH_ENABLED: true, MAX_REPLIES_PER_HOUR: 4 }, {}, dir);
  const flat = readConfigFile(dir);
  expect(flat.TG_API_ID).toBe(1234567);
  expect(flat.RESEARCH_ENABLED).toBe(true);
  expect(flat.MAX_REPLIES_PER_HOUR).toBe(4);
  expect(flat.AI_API_KEY).toBe("sk-test");
});

test("an empty value (null) reads as the empty string, like dotenv", () => {
  writeFullConfig({ ...minimalValues(), TG_PHONE: "" }, {}, dir);
  expect(readConfigFile(dir).TG_PHONE).toBe("");
});

test("a broken YAML file fails closed instead of reading as empty", () => {
  writeFileSync(configPath(), "bad: [unclosed\n");
  expect(() => readConfigFile(dir)).toThrow(/not valid YAML/);
});

test("unknown sections and fields are ignored on read", () => {
  writeFullConfig({ ...minimalValues() }, {}, dir);
  const text = readFileSync(configPath(), "utf8").replace(
    "guardrails:",
    "mystery:\n  what: ever\n\nguardrails:",
  );
  writeFileSync(configPath(), text);
  expect(readConfigFile(dir)).toEqual(expect.objectContaining(minimalValues()));
});

// ── writing ────────────────────────────────────────────────────────────────

test("writes land in their nested sections and round-trip", () => {
  writeConfigFile({ ...minimalValues(), RESEARCH_ENABLED: false, MIN_DELAY_MS: 9000 }, dir);
  const flat = readConfigFile(dir);
  expect(flat.RESEARCH_ENABLED).toBe(false);
  expect(flat.MIN_DELAY_MS).toBe(9000);
});

test("writes preserve comments, order and untouched keys", () => {
  writeFullConfig({ ...minimalValues(), AI_MODEL: "gpt-4.1-mini" }, {}, dir);
  const before = readFileSync(configPath(), "utf8");
  const withComments = before.replace("ai:", "ai:  # keep me");
  writeFileSync(configPath(), withComments);

  writeConfigFile({ AI_MODEL: "gpt-4.1-nano" }, dir);
  const after = readFileSync(configPath(), "utf8");
  expect(after).toContain("# keep me");
  expect(readConfigFile(dir).AI_MODEL).toBe("gpt-4.1-nano");
  // sections keep their canonical order
  expect(after.indexOf("telegram:")).toBeLessThan(after.indexOf("ai:"));
});

test("a repeated write of the same values is a stable no-op", () => {
  writeConfigFile({ ...minimalValues() }, dir);
  const before = readFileSync(configPath(), "utf8");
  writeConfigFile({ AI_MODEL: "gpt-4.1-mini" }, dir);
  expect(readFileSync(configPath(), "utf8")).toBe(before);
});

test("the written file is mode 0600 — it holds credentials", () => {
  writeConfigFile({ ...minimalValues() }, dir);
  const mode = (statSync(configPath()).mode & 0o777).toString(8);
  expect(mode).toBe("600");
});

test("unknown keys are rejected so writers cannot smuggle schema-less fields", () => {
  expect(() => writeConfigFile({ NOT_A_KEY: 1 }, dir)).toThrow(/unknown configuration key/);
});

test("the generated file documents itself with header and notes", () => {
  writeFullConfig({ ...minimalValues() }, {}, dir);
  const text = readFileSync(configPath(), "utf8");
  expect(text).toContain("2e3grams configuration");
  expect(text).toContain("api_hash: 0123456789abcdef0123456789abcdef # 32 hexadecimal characters");
  expect(text).toContain("telegram:");
});

// ── sections, keys, normalization ──────────────────────────────────────────

test("normalizeConfigKey accepts flat keys and dotted paths", () => {
  expect(normalizeConfigKey("AI_API_KEY")).toBe("AI_API_KEY");
  expect(normalizeConfigKey("ai.api_key")).toBe("AI_API_KEY");
  expect(normalizeConfigKey("research.enabled")).toBe("RESEARCH_ENABLED");
  expect(normalizeConfigKey("nonsense")).toBeNull();
  expect(normalizeConfigKey("")).toBeNull();
});

test("readConfigSection reads arbitrary sections like the proxy one", () => {
  writeFullConfig({ ...minimalValues() }, { proxy: { host: "127.0.0.1", port: 3001 } }, dir);
  expect(readConfigSection("proxy", dir)).toEqual({ host: "127.0.0.1", port: 3001 });
  expect(readConfigSection("nope", dir)).toEqual({});
});

test("every proxy field maps to an environment variable the server reads", () => {
  for (const env of Object.values(PROXY_FIELDS)) expect(env).toMatch(/^[A-Z][A-Z0-9_]*$/);
});

// ── loading through the Zod schema ──────────────────────────────────────────

test("loadAppConfig validates an in-memory source and applies defaults", () => {
  const config = loadAppConfig(minimalValues());
  expect(config.AI_MODEL_FAST).toBe("llama3.1-8B");
  expect(config.AI_FAST_BASE_URL).toBe("http://127.0.0.1:3001/v1");
  expect(config.RESEARCH_ENABLED).toBe(true);
});

test("loadAppConfig accepts YAML-native booleans and numbers", () => {
  const config = loadAppConfig({
    ...minimalValues(),
    RESEARCH_ENABLED: false,
    MAX_DELAY_MS: 30000,
  });
  expect(config.RESEARCH_ENABLED).toBe(false);
  expect(config.MAX_DELAY_MS).toBe(30000);
});

test("loadAppConfig reports missing keys and points at cordis.yml", () => {
  expect(() => loadAppConfig({})).toThrow(/cordis\.yml/);
});

test("loadAppConfig layers the environment over cordis.yml", () => {
  writeConfigFile({ ...minimalValues() }, dir);
  const previous = process.env.LOG_LEVEL;
  const originalCwd = process.cwd;
  process.env.LOG_LEVEL = "debug";
  process.cwd = () => dir; // point the default repo root at the temp dir
  try {
    const config = loadAppConfig();
    expect(config.LOG_LEVEL).toBe("debug"); // from the environment
    expect(config.AI_API_KEY).toBe("sk-test"); // from the file
  } finally {
    process.cwd = originalCwd;
    if (previous === undefined) delete process.env.LOG_LEVEL;
    else process.env.LOG_LEVEL = previous;
  }
});

test("loadDbConfig reads db_path and log settings", () => {
  writeConfigFile({ ...minimalValues(), DB_PATH: "data/other.sqlite", LOG_FILE: "x.log" }, dir);
  const config = loadDbConfig(readConfigFile(dir));
  expect(config.DB_PATH).toBe("data/other.sqlite");
  expect(config.LOG_FILE).toBe("x.log");
});

// ── native value conversion ────────────────────────────────────────────────

test("nativeConfigValue converts per the schema, strings stay strings", () => {
  expect(nativeConfigValue("MAX_REPLIES_PER_HOUR", "4")).toBe(4);
  expect(nativeConfigValue("RESEARCH_ENABLED", "true")).toBe(true);
  expect(nativeConfigValue("AI_API_KEY", "sk-xx")).toBe("sk-xx");
  expect(nativeConfigValue("ADMIN_PASSWORD", "hunter2")).toBe("hunter2"); // not in the schema
});

test("validateConfigField accepts good values and flags bad ones", () => {
  expect(validateConfigField("MAX_DELAY_MS", "5000")).toBeNull();
  expect(validateConfigField("MAX_DELAY_MS", "soon")).toMatch(/number/);
  expect(validateConfigField("TG_API_HASH", "tooshort")).toMatch(/32 hexadecimal/);
  expect(validateConfigField("ADMIN_PASSWORD", "anything")).toBeNull();
});

// ── the legacy .env migration ───────────────────────────────────────────────

test("parseDotEnvText parses values, ignores comments and trims padding", () => {
  expect(parseDotEnvText("# c\nA=1\nB=\n  C = hi \n\nD=x\n")).toEqual({
    A: "1",
    B: "",
    C: "hi",
    D: "x",
  });
});

test("the migration clones .env values into cordis.yml and purges the dotenv files", () => {
  writeFileSync(
    join(dir, ".env"),
    "TG_API_ID=1234567\n# comment\nPROXY_API_KEY=letmein\nLEFTOVER=nope\n",
  );
  writeFileSync(join(dir, ".env.example"), "TG_API_ID=1234567\n");

  expect(migrateLegacyDotEnv(dir)).toBe(true);

  const flat = readConfigFile(dir);
  expect(flat.TG_API_ID).toBe(1234567); // native, not the string "1234567"
  expect(existsSync(join(dir, ".env"))).toBe(false);
  expect(existsSync(join(dir, ".env.example"))).toBe(false);

  const text = readFileSync(configPath(), "utf8");
  expect(text).toContain("proxy:"); // proxy knobs moved to their own section
  expect(readConfigSection("proxy", dir).api_key).toBe("letmein");
  expect(text).toContain("extra:"); // unknown keys kept instead of dropped
  expect(readConfigSection("extra", dir).LEFTOVER).toBe("nope");
});

test("the migration is a no-op once cordis.yml exists, even with a .env present", () => {
  writeConfigFile({ ...minimalValues() }, dir);
  writeFileSync(join(dir, ".env"), "TG_API_ID=999\n");
  expect(migrateLegacyDotEnv(dir)).toBe(false);
  expect(readConfigFile(dir).TG_API_ID).toBe(1234567);
  expect(existsSync(join(dir, ".env"))).toBe(true); // untouched — yaml won already
});

test("a missing .env and a missing cordis.yml migrate nothing and stay quiet", () => {
  expect(migrateLegacyDotEnv(dir)).toBe(false);
  expect(existsSync(configPath())).toBe(false);
});

// ── module loading sanity ───────────────────────────────────────────────────

test("the generated config loads through the full schema", () => {
  writeFullConfig({ ...minimalValues(), ADMIN_PASSWORD: "" }, {}, dir);
  expect(() => loadAppConfig(readConfigFile(dir))).not.toThrow();
});

test("configFilePath names the file at the repo root", () => {
  expect(configFilePath(dir)).toBe(join(dir, CONFIG_FILE_NAME));
  expect(configFilePath()).toBe(join(process.cwd(), CONFIG_FILE_NAME));
});
