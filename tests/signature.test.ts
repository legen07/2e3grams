import { test, expect } from "bun:test";
import { appendSignature } from "../src/util/signature.ts";

const SIGNATURE = "AI response by @eli_aibot";

test("appends the signature as a footer line", () => {
  expect(appendSignature("nothing beats a friday deploy", SIGNATURE)).toBe(
    "nothing beats a friday deploy\nAI response by @eli_aibot",
  );
});

test("an empty or blank signature leaves the reply untouched", () => {
  expect(appendSignature("nothing beats a friday deploy", "")).toBe(
    "nothing beats a friday deploy",
  );
  expect(appendSignature("nothing beats a friday deploy", "   ")).toBe(
    "nothing beats a friday deploy",
  );
});

test("trims trailing whitespace before the footer", () => {
  expect(appendSignature("nothing beats a friday deploy\n\n  ", SIGNATURE)).toBe(
    "nothing beats a friday deploy\nAI response by @eli_aibot",
  );
});

test("never double-signs a reply that already carries the footer", () => {
  const signed = `nothing beats a friday deploy\n${SIGNATURE}`;
  expect(appendSignature(signed, SIGNATURE)).toBe(signed);
});

test("leaves a reply with no body unsigned", () => {
  expect(appendSignature("   ", SIGNATURE)).toBe("   ");
});
