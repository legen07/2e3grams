import { test, expect } from "bun:test";
import { logThinking } from "../src/ai/structured.ts";
import { log, setLogLevel } from "../src/logger.ts";
import { planDetail } from "../src/engine/pipeline.ts";
import type { EngagementPlan } from "../src/ai/brain.ts";

/** Spy on stdout so we see what the logger actually emitted. */
function spyOutput() {
  const writes: string[] = [];
  const orig = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: unknown) => {
    writes.push(String(chunk));
    return true;
  }) as typeof process.stdout.write;
  return { writes, restore: () => (process.stdout.write = orig) };
}

const plan: EngagementPlan = {
  shouldEngage: true,
  action: "reply",
  reaction: null,
  replyText: "he's back — card rescinded",
  productId: 42,
  rationale: "fresh facts verified by research",
  needsResearch: true,
  focus: ["messi red card 2026"],
};

test("logThinking records reasoning only when the model actually thought", () => {
  const { writes, restore } = spyOutput();
  setLogLevel("debug");

  logThinking("engagement plan", "  check the claim first  ", "strict");
  expect(writes).toHaveLength(1);
  const line = JSON.parse(writes[0]!.slice(writes[0]!.indexOf("{")));
  expect(line).toEqual({
    label: "engagement plan",
    rung: "strict",
    reasoning: "check the claim first",
  });

  // Empty or whitespace-only reasoning never reaches the log.
  logThinking("research step 1", undefined, "lenient");
  logThinking("research step 2", "   ", "strict");
  expect(writes).toHaveLength(1);

  restore();
  setLogLevel("info");
});

test("logThinking labels the rung that produced the reasoning", () => {
  const { writes, restore } = spyOutput();
  setLogLevel("debug");

  logThinking("plan", "strict reasoning here", "strict");
  logThinking("plan", "lenient reasoning here", "lenient");
  expect(writes).toHaveLength(2);
  expect(JSON.parse(writes[0]!.slice(writes[0]!.indexOf("{")))).toEqual({
    label: "plan",
    rung: "strict",
    reasoning: "strict reasoning here",
  });
  expect(JSON.parse(writes[1]!.slice(writes[1]!.indexOf("{")))).toEqual({
    label: "plan",
    rung: "lenient",
    reasoning: "lenient reasoning here",
  });

  restore();
  setLogLevel("info");
});

test("logThinking stays quiet at info level and above", () => {
  const { writes, restore } = spyOutput();
  setLogLevel("info"); // default — debug lines must not pass

  logThinking("plan", "hidden thinking", "strict");
  expect(writes).toHaveLength(0);

  restore();
  setLogLevel("debug");
});

test("planDetail logs the full engagement plan at debug", () => {
  const { writes, restore } = spyOutput();
  setLogLevel("debug");

  planDetail("-100", plan, "plan");
  expect(writes).toHaveLength(1);
  const line = JSON.parse(writes[0]!.slice(writes[0]!.indexOf("{")));
  expect(line).toEqual({
    chat: "-100",
    action: "reply",
    shouldEngage: true,
    rationale: "fresh facts verified by research",
    needsResearch: true,
    focus: ["messi red card 2026"],
    reaction: null,
    productId: 42,
    replyText: "he's back — card rescinded",
  });

  restore();
  setLogLevel("info");
});

test("planDetail distinguishes the grounded stage from the initial plan", () => {
  const { writes, restore } = spyOutput();
  setLogLevel("debug");

  const grounded = { ...plan, action: "ignore", replyText: "" } as EngagementPlan;
  planDetail("-100", grounded, "grounded");
  const line = JSON.parse(writes[0]!.slice(writes[0]!.indexOf("{")));
  expect(line).toEqual({
    chat: "-100",
    action: "ignore",
    shouldEngage: true,
    rationale: "fresh facts verified by research",
    needsResearch: true,
    focus: ["messi red card 2026"],
    reaction: null,
    productId: 42,
    replyText: "",
  });

  restore();
  setLogLevel("info");
});

test("planDetail stays quiet at info level and above", () => {
  const { writes, restore } = spyOutput();
  setLogLevel("info");

  planDetail("-100", plan, "plan");
  expect(writes).toHaveLength(0);

  restore();
  setLogLevel("debug");
});
