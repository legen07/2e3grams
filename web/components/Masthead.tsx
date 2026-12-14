"use client";

interface Props {
  version: string;
  groups: number;
  actionsToday: number;
  researchNotes: number;
  lastEvent: string | null;
  logEnabled: boolean;
}

export function Masthead({
  version,
  groups,
  actionsToday,
  researchNotes,
  lastEvent,
  logEnabled,
}: Props) {
  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return (
    <header className="mast">
      <div className="mast-top">
        <h1>
          2e3<em>grams</em>
        </h1>
        <div className="dateline">
          ACCRA · <b>{today.toUpperCase()}</b>
          <br />
          ISSUE <b>{version}</b> · CONTROL EDITION
          <br />
          {logEnabled ? (
            <span className="up">▲ WIRES LIVE</span>
          ) : (
            <span className="dn">▼ WIRES WAITING</span>
          )}
        </div>
      </div>
      <div className="subline">
        <div>
          <b>CONTROL</b> — ALL THE KNOBS
        </div>
        <div>
          GROUPS <b>{groups}</b>
        </div>
        <div>
          ACTIONS TODAY <b>{actionsToday}</b>
        </div>
        <div>
          RESEARCH NOTES <b>{researchNotes}</b>
        </div>
        <div>
          LAST EVENT <b>{lastEvent ? lastEvent.slice(11, 19) : "—"}</b>
        </div>
      </div>
    </header>
  );
}
