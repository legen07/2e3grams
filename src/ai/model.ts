import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import type { AppConfig } from "../config.ts";

export interface Models {
  /** Primary model that composes the messages the account posts. */
  model: LanguageModel;
  /** Cheaper model for the first-pass should-I-engage decision. */
  fast: LanguageModel;
}

/**
 * Creates OpenAI-compatible providers via the Vercel AI SDK.
 * Works with OpenAI, DeepSeek, OpenRouter, vLLM, Ollama's OpenAI shim and any
 * endpoint that speaks the OpenAI chat API — swap provider/model in .env only.
 * Add `@ai-sdk/anthropic` etc. and extend here to go beyond OpenAI-compatible.
 *
 * The primary and fast models may live on different endpoints: by default the
 * fast model talks to the bundled chatjimmy proxy (see CHATJIMMY_PROXY_BASE_URL),
 * while the primary model uses AI_BASE_URL.
 */
export function createModels(config: AppConfig): Models {
  const provider = createOpenAI({
    baseURL: config.AI_BASE_URL,
    apiKey: config.AI_API_KEY,
  });
  const fastProvider = createOpenAI({
    baseURL: config.AI_FAST_BASE_URL,
    apiKey: config.AI_FAST_API_KEY,
  });

  return {
    model: provider.chat(config.AI_MODEL),
    fast: fastProvider.chat(config.AI_MODEL_FAST),
  };
}
