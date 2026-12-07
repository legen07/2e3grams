/** Promise-based sleep. */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Waits a random duration inside [minMs, maxMs] so actions land at an
 * unpredictable, human-looking offset instead of instantly on arrival.
 */
export function humanDelay(minMs: number, maxMs: number): Promise<void> {
  const span = Math.max(0, maxMs - minMs);
  const jitter = span > 0 ? Math.random() * span : 0;
  return sleep(minMs + jitter);
}
