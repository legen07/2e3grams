"use client";

interface Props {
  groups: number;
  actionsToday: number;
  researchNotes: number;
  logFile: string | null;
  dbPath: string;
}

export function Ticker({ groups, actionsToday, researchNotes, logFile, dbPath }: Props) {
  return (
    <div className="ticker">
      <b>GUARDRAIL</b> {actionsToday} counted actions today &nbsp;·&nbsp; <b>GROUPS</b> {groups}{" "}
      watched &nbsp;·&nbsp; <b>RESEARCH</b> {researchNotes} notes cached &nbsp;·&nbsp;{" "}
      <b>LOG_FILE</b> {logFile ?? "off"} &nbsp;·&nbsp; <b>DB</b> {dbPath} &nbsp;·&nbsp;{" "}
      <span>Panels read live; env edits apply on next bot start</span>
    </div>
  );
}
