import { test, expect } from "bun:test";
import { appendSignature, signatureSpan, splitSignature } from "../src/util/signature.ts";

const SIGNATURE = "AI response by eli_aibot";

test("separates the footer from the reply with a blank line", () => {
  expect(appendSignature("nothing beats a friday deploy", SIGNATURE)).toBe(
    "nothing beats a friday deploy\n\nAI response by eli_aibot",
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
    "nothing beats a friday deploy\n\nAI response by eli_aibot",
  );
});

test("never double-signs a reply that already carries the footer", () => {
  const signed = `nothing beats a friday deploy\n\n${SIGNATURE}`;
  expect(appendSignature(signed, SIGNATURE)).toBe(signed);
});

test("leaves a reply with no body unsigned", () => {
  expect(appendSignature("   ", SIGNATURE)).toBe("   ");
});

test("locates the footer span of a signed reply", () => {
  const signed = appendSignature("nothing beats a friday deploy", SIGNATURE);
  expect(signatureSpan(signed, SIGNATURE)).toEqual({
    offset: "nothing beats a friday deploy".length + 2,
    length: SIGNATURE.length,
  });
});

test("an unsigned reply has no footer span", () => {
  expect(signatureSpan("nothing beats a friday deploy", "")).toBe(null);
  expect(signatureSpan("nothing beats a friday deploy", "a different footer")).toBe(null);
});

test("splits the footer into an italic lead-in and a mono handle", () => {
  expect(splitSignature(SIGNATURE)).toEqual({
    lead: "AI response by ",
    handle: "eli_aibot",
  });
});

test("a single-token footer has no lead-in", () => {
  expect(splitSignature("eli_aibot")).toEqual({ lead: "", handle: "eli_aibot" });
});

test("a blank footer splits into two empty parts", () => {
  expect(splitSignature("  ")).toEqual({ lead: "", handle: "" });
});
