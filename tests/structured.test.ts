import { test, expect } from "bun:test";
import { z } from "zod";
import { describeShape, extractJsonObject, parseLenient } from "../src/ai/structured.ts";

const schema = z.object({
  flag: z.boolean(),
  action: z.enum(["reply", "ignore"]),
  reaction: z.string().nullable(),
  focus: z.array(z.string()).max(4),
  count: z.number().optional(),
});

test("extractJsonObject takes clean JSON as-is", () => {
  expect(extractJsonObject('{"a": 1}')).toBe('{"a": 1}');
});

test("extractJsonObject strips code fences and surrounding prose", () => {
  const fenced = 'Sure! Here you go:\n```json\n{"flag": true}\n```\nHope that helps.';
  expect(extractJsonObject(fenced)).toBe('{"flag": true}');
});

test("extractJsonObject balances nested braces and ignores braces inside strings", () => {
  const nested = '{"focus": ["brace { inside} a string", "x"], "meta": {"deep": 1}} tail';
  expect(extractJsonObject(nested)).toBe(
    '{"focus": ["brace { inside} a string", "x"], "meta": {"deep": 1}}',
  );
});

test("extractJsonObject returns null without an object or with unbalanced braces", () => {
  expect(extractJsonObject("no json here")).toBe(null);
  expect(extractJsonObject("")).toBe(null);
  expect(extractJsonObject('{"a": {"b": 1}')).toBe(null);
});

test("parseLenient validates prose-wrapped JSON against the schema", () => {
  const wrapped =
    'Thought: I will reply.\n```json\n{"flag": true, "action": "reply", "reaction": null, "focus": ["one claim"]}\n```';
  const parsed = parseLenient(schema, wrapped);
  expect(parsed).toEqual({
    flag: true,
    action: "reply",
    reaction: null,
    focus: ["one claim"],
  });
});

test("parseLenient rejects schema-invalid or missing JSON", () => {
  expect(parseLenient(schema, '{"flag": "not a bool"}')).toBe(null);
  expect(parseLenient(schema, '{"flag": true}')).toBe(null); // missing required fields
  expect(parseLenient(schema, "the model just talked")).toBe(null);
  expect(parseLenient(schema, '{"action": "reply", "extra": 1}')).toBe(null); // missing fields
});

test("parseLenient accepts extra fields the schema did not ask for", () => {
  const parsed = parseLenient(
    schema,
    '{"flag": false, "action": "ignore", "reaction": "👍", "focus": [], "chatter": "ignored"}',
  );
  expect(parsed?.action).toBe("ignore");
  expect(parsed?.reaction).toBe("👍");
});

test("describeShape renders the schema as a prompt-friendly field list", () => {
  const shape = describeShape(schema);
  expect(shape).toContain("flag: boolean");
  expect(shape).toContain('action: "reply" | "ignore"');
  expect(shape).toContain("reaction: string or null");
  expect(shape).toContain("focus: array of string");
  expect(shape).toContain("count: number");
});

test("describeShape carries authored descriptions into the retry prompt", () => {
  const described = z.object({ flag: z.boolean().describe("whether to engage") });
  expect(describeShape(described)).toContain("flag: boolean — whether to engage");
});
