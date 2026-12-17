"use client";

/** A failed action: the message to show and how to re-run it. */
export interface FailedAction {
  message: string;
  retry: () => void;
}

/**
 * Renders per-row API failures with Retry and Dismiss buttons, so a failed
 * request is not just visible but actionable (audit #38).
 *
 * The Retry button re-runs the stored closure (built by `run` in the tab),
 * which clears the error first and re-fetches on success.
 */
export function RetryErrors({
  errors,
}: {
  errors: Record<string, FailedAction>;
}) {
  return Object.entries(errors).map(([key, fail]) => (
    <div key={key} className="err-row">
      <span className="msg">
        ✖ {key}: {fail.message}
      </span>
      <button type="button" className="mini" onClick={() => fail.retry()}>
        Retry
      </button>
    </div>
  ));
}
