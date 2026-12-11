import { test, expect } from "bun:test";
import { AnaloguePause } from "../src/engine/pause.ts";

/** Deterministic clock: tests advance time by hand instead of waiting. */
function fakeClock() {
  let now = 1_700_000_000_000;
  return { advance: (ms: number) => (now += ms), clock: () => now };
}

test("stays open before anything arms the pause", () => {
  const { clock } = fakeClock();
  const pause = new AnaloguePause(60_000, clock);
  expect(pause.paused).toBe(false);
});

test("arms for the requested duration and reopens once it passes", () => {
  const { advance, clock } = fakeClock();
  const pause = new AnaloguePause(60_000, clock);
  expect(pause.arm()).toBe(60_000);
  expect(pause.paused).toBe(true);
  advance(59_999);
  expect(pause.paused).toBe(true);
  advance(1);
  expect(pause.paused).toBe(false);
  expect(pause.remainingMs).toBe(0);
});

test("clamps values below 20s up to the floor", () => {
  const { advance, clock } = fakeClock();
  const pause = new AnaloguePause(5_000, clock);
  expect(pause.arm()).toBe(20_000);
  advance(19_999);
  expect(pause.paused).toBe(true);
  advance(1);
  expect(pause.paused).toBe(false);
});

test("clamps values above 6min down to the ceiling", () => {
  const { advance, clock } = fakeClock();
  const pause = new AnaloguePause(10 * 60_000, clock);
  expect(pause.arm()).toBe(360_000);
  advance(359_999);
  expect(pause.paused).toBe(true);
  advance(1);
  expect(pause.paused).toBe(false);
});

test("resume needs no timer to fire — passing the deadline alone reopens it", () => {
  const { advance, clock } = fakeClock();
  const pause = new AnaloguePause(60_000, clock);
  pause.arm();
  // Nothing cancels or clears anything: the clock simply moves past the gate.
  advance(60_001);
  expect(pause.paused).toBe(false);
});

test("rearms a fresh window once reopened", () => {
  const { advance, clock } = fakeClock();
  const pause = new AnaloguePause(60_000, clock);
  pause.arm();
  advance(60_000);
  expect(pause.paused).toBe(false);
  expect(pause.arm()).toBe(60_000);
  expect(pause.paused).toBe(true);
});

test("remaining time counts down inside the window", () => {
  const { advance, clock } = fakeClock();
  const pause = new AnaloguePause(60_000, clock);
  pause.arm();
  advance(10_000);
  expect(pause.remainingMs).toBe(50_000);
});
