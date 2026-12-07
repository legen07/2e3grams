import { test, expect } from "bun:test";
import { openDb } from "../src/db/client.ts";
import { Guardrail, type GuardrailLimits } from "../src/engine/guardrail.ts";

function freshGuardrail(limits: GuardrailLimits): Guardrail {
  return new Guardrail(openDb(":memory:"), limits);
}

test("allows acting when nothing has happened yet", () => {
  const guardrail = freshGuardrail({ maxPerHour: 2, maxPerDay: 10, cooldownMs: 0 });
  expect(guardrail.check("-1001").allowed).toBe(true);
});

test("blocks once the hourly cap is hit", () => {
  const guardrail = freshGuardrail({ maxPerHour: 2, maxPerDay: 10, cooldownMs: 0 });
  guardrail.note("-1001", "reply");
  guardrail.note("-1001", "reaction");
  const verdict = guardrail.check("-1001");
  expect(verdict.allowed).toBe(false);
  expect(verdict.reason).toContain("hourly cap");
});

test("blocks once the daily cap is hit", () => {
  const guardrail = freshGuardrail({ maxPerHour: 100, maxPerDay: 3, cooldownMs: 0 });
  guardrail.note("-1001", "reply");
  guardrail.note("-1001", "reply");
  guardrail.note("-1001", "reply");
  const verdict = guardrail.check("-1001");
  expect(verdict.allowed).toBe(false);
  expect(verdict.reason).toContain("daily cap");
});

test("blocks during cooldown right after acting", () => {
  const guardrail = freshGuardrail({ maxPerHour: 10, maxPerDay: 100, cooldownMs: 60_000 });
  guardrail.note("-1001", "reply");
  const verdict = guardrail.check("-1001");
  expect(verdict.allowed).toBe(false);
  expect(verdict.reason).toContain("cooling down");
});

test("limits are enforced per chat", () => {
  const guardrail = freshGuardrail({ maxPerHour: 1, maxPerDay: 10, cooldownMs: 0 });
  guardrail.note("-1001", "reply");
  expect(guardrail.check("-1001").allowed).toBe(false);
  expect(guardrail.check("-1002").allowed).toBe(true);
});
