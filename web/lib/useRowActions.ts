"use client";

import { useState } from "react";
import type { FailedAction } from "../components/RetryErrors.tsx";

/**
 * Shared per-row action runner for the runtime tabs (groups, products,
 * research notes).
 *
 * Tracks two things per row key:
 * - **in-flight**: a request is running for this key, so the buttons for that
 *   row are disabled — a rapid double-click cannot fire the same mutation
 *   twice (audit #40).
 * - **error**: the failure message plus a retry closure, rendered by
 *   `RetryErrors` (audit #38).
 *
 * The retry closure re-runs the same request through `run`, which clears the
 * error first and re-enables the buttons.
 */
export function useRowActions(onChanged: () => void) {
  const [rowError, setRowError] = useState<Record<string, FailedAction>>({});
  const [inFlight, setInFlight] = useState<ReadonlySet<string>>(() => new Set());

  const run = (key: string, req: () => Promise<unknown>) => {
    setInFlight((s) => new Set(s).add(key));
    setRowError((r) => {
      const next = { ...r };
      delete next[key];
      return next;
    });
    req()
      .then(onChanged)
      .catch((err) => {
        setRowError((r) => ({
          ...r,
          [key]: {
            message: err instanceof Error ? err.message : String(err),
            retry: () => run(key, req),
          },
        }));
      })
      .finally(() => {
        setInFlight((s) => {
          const next = new Set(s);
          next.delete(key);
          return next;
        });
      });
  };

  /** True while a request for this row key is running. */
  const busy = (key: string): boolean => inFlight.has(key);

  return { rowError, run, busy };
}
