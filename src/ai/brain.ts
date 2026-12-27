import { type LanguageModel } from "ai";
import { z } from "zod";
import type { MemoryEntry } from "../db/memory.ts";
import { log } from "../logger.ts";
import { generateObjectTolerant } from "./structured.ts";

const planSchema = z.object({
  shouldEngage: z
    .boolean()
    .describe(
      "Whether acting on the newest message is natural and adds value. False when staying quiet is the better move.",
    ),
  action: z
    .enum(["reply", "react", "reply_and_react", "ignore"])
    .describe("'ignore' = stay quiet, 'react' = single emoji, 'reply' = write a message."),
  reaction: z
    .string()
    .nullable()
    .describe("Exactly one emoji for a reaction, null when not reacting."),
  replyText: z
    .string()
    .describe(
      "The message text to post. Empty string when not replying. Short, casual, group-chat tone.",
    ),
  productId: z
    .number()
    .int()
    .nullable()
    .describe("Catalog id of the one product you mention, or null when you mention none."),
  rationale: z.string().describe("One short sentence explaining the decision."),
  needsResearch: z
    .boolean()
    .describe(
      "True when the recent messages state claims the reply would repeat as fact, and those claims go stale — sports, injuries, suspensions, results, news, prices, releases, people's current situation. False for opinions, plans, banter or small talk.",
    ),
  focus: z
    .array(z.string())
    .max(4)
    .describe(
      "When needsResearch: 1-4 short search-ready phrases naming each claim to verify, e.g. 'messi red card status'. Empty otherwise.",
    ),
});

export type EngagementPlan = z.infer<typeof planSchema>;

export interface PlanInput {
  model: LanguageModel;
  instructions: string;
  history: MemoryEntry[];
}

/**
 * Single model call that decides whether and how the account acts, and writes
 * the reply when it does. Structured output keeps the decision auditable.
 *
 * A second call with the same history plus web notes (see pipeline.ts) is how
 * a claim-bearing message gets re-planned once the thinking loop has verified
 * what is currently true — the two-call equivalent of jina-ai/node-DeepResearch
 * answering, being evaluated, and answering again.
 */
export async function planEngagement(input: PlanInput): Promise<EngagementPlan> {
  const messages = input.history.map((entry) => ({
    role: (entry.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
    content: entry.author ? `${entry.author}: ${entry.content}` : entry.content,
  }));

  const plan = await generateObjectTolerant({
    model: input.model,
    schema: planSchema,
    instructions: input.instructions,
    messages,
    temperature: 0.2, // lower temperature for more deterministic structured output
    label: "engagement plan",
  });

  if (plan !== null) return plan;

  // Both rungs failed (see ./structured.ts) — return a safe default.
  log.error("planning failed — no usable output from the model");
  return {
    shouldEngage: false,
    action: "ignore",
    reaction: null,
    replyText: "",
    productId: null,
    rationale: "Failed to parse model output; staying quiet.",
    needsResearch: false,
    focus: [],
  };
}
