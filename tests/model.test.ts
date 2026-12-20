import { test, expect } from "bun:test";
import { loadAppConfig } from "../src/config.ts";
import { createModels } from "../src/ai/model.ts";

/** Minimal valid env — everything else falls back to its schema default. */
function minimalEnv(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    TG_API_ID: "1234567",
    TG_API_HASH: "0123456789abcdef0123456789abcdef",
    AI_BASE_URL: "https://api.openai.com/v1",
    AI_API_KEY: "sk-test",
    AI_MODEL: "gpt-4.1-mini",
    ...overrides,
  };
}

test("the fast model defaults to the bundled chatjimmy proxy", () => {
  const config = loadAppConfig(minimalEnv());
  expect(config.AI_MODEL_FAST).toBe("llama3.1-8B");
  expect(config.AI_FAST_BASE_URL).toBe("http://127.0.0.1:3001/v1");
  expect(config.AI_FAST_API_KEY).toBe("chatjimmy");
});

test("the fast endpoint can be pointed back at the primary one", () => {
  const config = loadAppConfig(
    minimalEnv({
      AI_FAST_BASE_URL: "https://api.openai.com/v1",
      AI_FAST_API_KEY: "sk-fast",
      AI_MODEL_FAST: "gpt-4.1-nano",
    }),
  );
  expect(config.AI_MODEL_FAST).toBe("gpt-4.1-nano");
  expect(config.AI_FAST_BASE_URL).toBe("https://api.openai.com/v1");
  expect(config.AI_FAST_API_KEY).toBe("sk-fast");
});

test("createModels wires each model to its own endpoint", () => {
  const config = loadAppConfig(minimalEnv());
  const models = createModels(config);
  // `LanguageModel` is a union in AI SDK v7, so reach for the id structurally.
  const modelIdOf = (model: unknown): string => (model as { modelId: string }).modelId;
  expect(modelIdOf(models.model)).toBe("gpt-4.1-mini");
  expect(modelIdOf(models.fast)).toBe("llama3.1-8B");
});
