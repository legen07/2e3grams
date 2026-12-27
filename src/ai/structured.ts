import { generateObject, generateText, type LanguageModel } from "ai";
import { z } from "zod";
import { log } from "../logger.ts";

/**
 * Structured output, two rungs — because "the model must return JSON" is
 * enforced at different places depending on the endpoint:
 *
 *  1. strict — generateObject asks the endpoint for native JSON/tool mode.
 *     Works with OpenAI, Gemini, OpenRouter, vLLM with JSON mode… but is
 *     silently ignored by endpoints like the bundled chatjimmy proxy, which
 *     pass response_format straight through to an upstream that never heard
 *     of it and answer with prose.
 *  2. lenient — retry as plain text with the exact shape spelled out in the
 *     prompt, then mine the JSON back out of whatever came back: code fences
 *     stripped, surrounding prose ignored, braces balanced by hand so nested
 *     braces inside string values don't fool a regex.
 *
 * Both rungs failing returns null — callers keep their own safe fallback
 * (stay quiet, break the research loop). Auth errors and rate limits are not
 * retried: a second call cannot fix those.
 *
 * Reasoning-capable endpoints (DeepSeek-R1, OpenAI o-series, …) return a
 * chain-of-thought alongside the answer. Whatever rung lands, that thinking
 * is mirrored into the `debug` log under the caller-supplied `label`, so the
 * operator can replay the decision trail with LOG_LEVEL=debug.
 */
export async function generateObjectTolerant<T>(args: {
  model: LanguageModel;
  schema: z.ZodType<T>;
  temperature?: number;
  /** Planner-style call: instructions + message history. */
  instructions?: string;
  messages?: { role: "user" | "assistant"; content: string }[];
  /** Loop-style call: system + prompt. */
  system?: string;
  prompt?: string;
  /** Names this call in the debug log, e.g. "engagement plan". */
  label?: string;
}): Promise<T | null> {
  const { model, schema, temperature } = args;
  const label = args.label ?? "structured call";

  const callStrict = () =>
    args.messages
      ? generateObject({
          model,
          schema,
          temperature,
          instructions: args.instructions,
          messages: args.messages,
        })
      : generateObject({
          model,
          schema,
          temperature,
          instructions: args.instructions,
          system: args.system,
          prompt: args.prompt ?? "",
        });

  try {
    const strict = await callStrict();
    logThinking(label, strict.reasoning, "strict");
    return strict.object;
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 401 || status === 403 || status === 429) return null;
    log.debug("structured strict attempt failed; retrying as plain text", {
      label,
      error: String(err),
    });
  }

  const demand = `Reply with ONLY a JSON object — no markdown, no code fences, no prose — with exactly these fields:\n${describeShape(schema)}`;

  const callLenient = () =>
    args.messages
      ? generateText({
          model,
          temperature,
          instructions: args.instructions,
          messages: [...args.messages, { role: "user" as const, content: demand }],
        })
      : generateText({
          model,
          temperature,
          instructions: args.instructions,
          system: args.system,
          prompt: `${args.prompt ?? ""}\n\n${demand}`.trim(),
        });

  try {
    const result = await callLenient();
    const parsed = parseLenient(schema, result.text);
    logThinking(label, result.reasoningText, "lenient");
    if (parsed !== null) {
      log.info("structured output recovered via plain-text retry", {
        finish: result.finishReason,
      });
    }
    return parsed;
  } catch (err) {
    log.debug("structured lenient attempt failed", { label, error: String(err) });
    return null;
  }
}

/**
 * Drops the thinking trail into the debug log — one line per model call,
 * only when the endpoint actually emitted reasoning, and never at a higher
 * level: plain answers stay invisible unless the operator opts in.
 */
export function logThinking(
  label: string,
  reasoning: string | undefined,
  rung: "strict" | "lenient",
): void {
  const text = reasoning?.trim();
  if (!text) return;
  log.debug("model thinking", { label, rung, reasoning: text });
}

/**
 * Pulls the first balanced JSON object out of a model reply — clean JSON,
 * ```json fences, or prose wrapping the object. Unbalanced braces or no
 * object at all → null.
 */
export function extractJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const char = text[i]!;
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth++;
    else if (char === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }

  return null;
}

/** Extracts, JSON-parses and validates against the schema — or null. */
export function parseLenient<T>(schema: z.ZodType<T>, text: string): T | null {
  const candidate = extractJsonObject(text);
  if (candidate === null) return null;

  let json: unknown;
  try {
    json = JSON.parse(candidate);
  } catch {
    return null;
  }

  const result = schema.safeParse(json);
  return result.success ? result.data : null;
}

/**
 * Renders a Zod object schema as a compact `field: type` list for prompts.
 * Field descriptions authored with `.describe()` are appended, so the retry
 * prompt carries the same guidance the strict JSON mode got.
 */
export function describeShape(schema: z.ZodType): string {
  if (!(schema instanceof z.ZodObject)) return "(a JSON object as described above)";

  const lines: string[] = [];
  for (const [key, field] of Object.entries((schema as z.ZodObject<z.ZodRawShape>).shape)) {
    const described = field as z.ZodType & { description?: string };
    const hint = described.description ? ` — ${described.description}` : "";
    lines.push(`${key}: ${typeName(field)}${hint}`);
  }
  return lines.join("\n");
}

function typeName(field: z.core.$ZodType): string {
  if (field instanceof z.ZodOptional || field instanceof z.ZodDefault) {
    return typeName(field.unwrap());
  }
  if (field instanceof z.ZodNullable) return `${typeName(field.unwrap())} or null`;
  if (field instanceof z.ZodString) return "string";
  if (field instanceof z.ZodBoolean) return "boolean";
  if (field instanceof z.ZodNumber) return "number";
  if (field instanceof z.ZodArray) return `array of ${typeName(field.element)}`;
  if (field instanceof z.ZodEnum) return field.options.map((value) => `"${value}"`).join(" | ");
  return "value";
}
