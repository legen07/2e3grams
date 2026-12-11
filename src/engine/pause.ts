/**
 * Analogue new-message pause.
 *
 * Arming it makes the new-message listener go quiet for a bounded window: every
 * message that arrives while the window is open is dropped before it reaches
 * the pipeline, globally, in every group. The point is blast containment —
 * Telegram redelivers the same update several times (gap recovery, reconnect
 * catch-up, container re-sends), and without a gate each copy gets processed
 * and answered. With the gate, only the first copy ever is.
 *
 * "Analogue" by design: resume is not a timer to clear, a callback that can
 * fail, or a state machine that can wedge. The gate is a deadline compared
 * against the clock, so it reopens purely because time advances — no matter
 * what else happens. The deadline itself is clamped to MAX_PAUSE_MS, so even a
 * misconfigured value can never freeze the bot. Work already in flight when the
 * pause arms is never interrupted: the gate only stops new runs from starting.
 */

/** The pause never opens sooner than this, whatever the config asks for. */
const MIN_PAUSE_MS = 20_000;
/** Hard ceiling: the listener always resumes on its own within 6 minutes. */
const MAX_PAUSE_MS = 6 * 60_000;

export class AnaloguePause {
  private deadline = 0;

  /**
   * @param requestedMs Requested window length in ms. Clamped into
   *   [MIN_PAUSE_MS, MAX_PAUSE_MS] on every arm, so the config cannot ask for
   *   less than 20s or more than 6 minutes.
   * @param now Injectable clock — tests drive time by hand instead of waiting.
   */
  constructor(
    private readonly requestedMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Starts a pause window and returns the effective duration it was clamped
   * to. Messages already past the gate (being handled) are unaffected — only
   * later arrivals see the window.
   */
  arm(): number {
    const duration = Math.min(MAX_PAUSE_MS, Math.max(MIN_PAUSE_MS, this.requestedMs));
    this.deadline = this.now() + duration;
    return duration;
  }

  /** True while the window is open — later messages should be dropped. */
  get paused(): boolean {
    return this.now() < this.deadline;
  }

  /** Milliseconds left in the current window; 0 once it has reopened. */
  get remainingMs(): number {
    return Math.max(0, this.deadline - this.now());
  }
}
