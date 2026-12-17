"use client";

import { useState } from "react";
import { api, type ResearchStat } from "../lib/client.ts";

interface Props {
  stats: ResearchStat[];
  onChanged: () => void;
}

export function ResearchDataTab({ stats, onChanged }: Props) {
  const [rowError, setRowError] = useState<Record<string, string>>({});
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
                        api(`/api/research?chatId=${encodeURIComponent(s.chatId)}`, {
                          method: "DELETE",
                        })
                          .then(onChanged)
                          .catch((err) => {
                            setRowError((r) => ({
                              ...r,
                              [s.chatId]:
                                err instanceof Error ? err.message : String(err),
                            }));
                            setTimeout(() => {
                              setRowError((r) => {
                                const next = { ...r };
                                delete next[s.chatId];
                                return next;
                              });
                            }, 5000);
                          })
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
      {Object.entries(rowError).map(([chatId, message]) => (
        <div key={chatId} className="err">
          ✖ {chatId}: {message}
        </div>
      ))}
    </div>
  );
}
