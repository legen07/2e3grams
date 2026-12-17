"use client";

import { useState } from "react";
import { api, type ResearchStat } from "../lib/client.ts";
import { RetryErrors, type FailedAction } from "./RetryErrors.tsx";

interface Props {
  stats: ResearchStat[];
  onChanged: () => void;
}

export function ResearchDataTab({ stats, onChanged }: Props) {
  const [rowError, setRowError] = useState<Record<string, FailedAction>>({});

  /** Runs one row action: clears any prior error for the key, refreshes on
   *  success, and on failure stores the message plus a retry closure. */
  const run = (key: string, req: () => Promise<unknown>) => {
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
      });
  };

  return (
    <div>
      <div className="sec-k">
        Research notes <span>/</span> cache
      </div>
      <p className="sec-d">
        Verified facts the loop wrote, keyed per group + claim set. Notes are reused while fresh
        (RESEARCH_NOTE_FRESH_MS) — clearing a group forces a re-check on the next claim-bearing
        message.
      </p>
      <table>
        <thead>
          <tr>
            <th>Group</th>
            <th>Notes</th>
            <th>Last verified</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {stats.length === 0 ? (
            <tr>
              <td colSpan={4} className="kd">
                No research notes yet.
              </td>
            </tr>
          ) : (
            stats.map((s) => (
              <tr key={s.chatId}>
                <td>
                  <div className="kn">{s.chatId}</div>
                </td>
                <td className="val">{s.total}</td>
                <td className="val">
                  {s.latest
                    ? new Date(s.latest).toISOString().slice(0, 16).replace("T", " ") + "Z"
                    : "—"}
                </td>
                <td>
                  <div className="row-actions">
                    <button
                      className="mini danger"
                      onClick={() =>
                        run(
                          s.chatId,
                          () =>
                            api(`/api/research?chatId=${encodeURIComponent(s.chatId)}`, {
                              method: "DELETE",
                            }),
                        )
                      }
                    >
                      Clear
                    </button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <RetryErrors errors={rowError} />
    </div>
  );
}
