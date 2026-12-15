"use client";

import { useState } from "react";
import type { ActionRow, LogLine } from "../lib/client.ts";
import { fmtTime } from "../lib/client.ts";

type Level = "ALL" | "INFO" | "WARN" | "ERROR" | "DEBUG";

interface Props {
  lines: LogLine[];
  actions: ActionRow[];
  enabled: boolean;
  path: string | null;
  className?: string;
}

export function Wires({ lines, actions, enabled, path, className }: Props) {
  const [level, setLevel] = useState<Level>("ALL");
  const shown = level === "ALL" ? lines : lines.filter((l) => l.level === level);

  return (
    <aside className={`wires ${className ?? ""}`}>
      <div className="wires-h">
        <h3>The wires</h3>
        <span className="live">● {enabled ? "live" : "no file"}</span>
        <div className="f">
          {(["ALL", "INFO", "WARN", "ERROR", "DEBUG"] as Level[]).map((l) => (
            <button key={l} className={level === l ? "on" : ""} onClick={() => setLevel(l)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {!enabled && (
        <div className="wires-note">
          <b>No log file to tail.</b> The logger mirrors to <code>LOG_FILE</code> (default{" "}
          <code>data/logs/2e3grams.log</code>) — the bot creates it on its next start, then this
          rail follows it live. The counted action ledger below is always available.
          {path ? (
            <>
              {" "}
              Pending path: <code>{path}</code>
            </>
          ) : null}
        </div>
      )}

      {shown.length === 0 && enabled && (
        <div className="wires-note">No lines at this level yet.</div>
      )}

      {shown.map((line, i) => (
        <div key={i} className={`wire ${line.level === "ERROR" ? "flash" : ""}`}>
          <div className="wire-meta">
            <span className="ts">{line.ts.slice(11, 19)}</span>
            <span className={`lv ${line.level.toLowerCase()}`}>{line.level}</span>
          </div>
          <span className="m">{line.message}</span>
        </div>
      ))}

      <div className="sub-h">Action ledger — counted by the guardrail</div>
      {actions.length === 0 && <div className="wires-note">No counted actions yet.</div>}
      {actions.map((a, i) => (
        <div key={i} className="act-row">
          <span className="ts">{fmtTime(a.ts)}</span>
          <span className="a">{a.action}</span>
          <span className="c">
            {a.chat_id}
            {a.message_id !== null ? ` · msg ${a.message_id}` : ""}
          </span>
        </div>
      ))}
    </aside>
  );
}
