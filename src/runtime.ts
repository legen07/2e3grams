import type { LanguageModel } from "ai";
import type { Database } from "bun:sqlite";
import type { AppConfig } from "./config.ts";
import type { Guardrail } from "./engine/guardrail.ts";

/** Everything the pipeline needs, wired once at startup. */
export interface Runtime {
  db: Database;
  config: AppConfig;
  guardrail: Guardrail;
  model: LanguageModel;
  fastModel: LanguageModel;
}
