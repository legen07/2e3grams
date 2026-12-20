import { test, expect } from "bun:test";
import { MessageDedup } from "../src/engine/dedup.ts";

test("the first claim of a message wins", () => {
  const dedup = new MessageDedup();
  expect(dedup.claim("-1001234567890", 42)).toBe(true);
});

test("every later claim of the same message is rejected", () => {
  const dedup = new MessageDedup();
  dedup.claim("-1001234567890", 42);
  expect(dedup.claim("-1001234567890", 42)).toBe(false);
  expect(dedup.claim("-1001234567890", 42)).toBe(false);
});

test("the same message id in a different chat is a different message", () => {
  const dedup = new MessageDedup();
  dedup.claim("-1001111111111", 42);
  expect(dedup.claim("-1002222222222", 42)).toBe(true);
  expect(dedup.claim("-1002222222222", 42)).toBe(false);
});

test("a different message id in the same chat is a different message", () => {
  const dedup = new MessageDedup();
  dedup.claim("-1001234567890", 42);
  expect(dedup.claim("-1001234567890", 43)).toBe(true);
});

test("claims are bounded — the oldest is evicted once capacity is reached", () => {
  const dedup = new MessageDedup(3);
  dedup.claim("-chat-a", 1);
  dedup.claim("-chat-b", 2);
  dedup.claim("-chat-c", 3);
  expect(dedup.size).toBe(3);

  // A fourth claim makes room by dropping the oldest one.
  expect(dedup.claim("-chat-d", 4)).toBe(true);
  expect(dedup.size).toBe(3);
  expect(dedup.claim("-chat-a", 1)).toBe(true); // evicted, so claimable again
  expect(dedup.claim("-chat-c", 3)).toBe(false); // still remembered
});

test("size tracks how many distinct messages are remembered", () => {
  const dedup = new MessageDedup();
  expect(dedup.size).toBe(0);
  dedup.claim("-1001234567890", 42);
  dedup.claim("-1001234567890", 42); // rejected, does not grow the set
  expect(dedup.size).toBe(1);
});
