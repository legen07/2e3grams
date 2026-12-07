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
 * Creates an OpenAI-compatible provider via the Vercel AI SDK.
 * Works with OpenAI, DeepSeek, OpenRouter, vLLM, Ollama's OpenAI shim and any
 * endpoint that speaks the OpenAI chat API — swap provider/model in .env only.
 * Add `@ai-sdk/anthropic` etc. and extend here to go beyond OpenAI-compatible.
 */
export function createModels(config: AppConfig): Models {
  const provider = createOpenAI({
    baseURL: config.AI_BASE_URL,
    apiKey: config.AI_API_KEY,
  });

  return {
    model: provider.chat(config.AI_MODEL),
    fast: provider.chat(config.AI_MODEL_FAST || config.AI_MODEL),
  };
}
