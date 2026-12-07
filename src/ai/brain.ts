import { generateObject, type LanguageModel } from "ai";
import { z } from "zod";
import type { MemoryEntry } from "../db/memory.ts";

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
 */
export async function planEngagement(input: PlanInput): Promise<EngagementPlan> {
  const messages = input.history.map((entry) => ({
    role: (entry.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
    content: entry.author ? `${entry.author}: ${entry.content}` : entry.content,
  }));

  const result = await generateObject({
    model: input.model,
    schema: planSchema,
    instructions: input.instructions,
    messages,
    temperature: 0.8,
  });

  return result.object;
}
