"use client";

import type { CategoryView } from "../lib/client.ts";

export type TabId =
  | "connection"
  | "intelligence"
  | "identity"
  | "rate"
  | "pause"
  | "research"
  | "system"
  | "limits"
  | "groups"
  | "products"
  | "research-data";

interface Props {
  categories: CategoryView[];
  groups: number;
  products: number;
  active: TabId;
  onSelect: (tab: TabId) => void;
  onRestart?: () => void;
  restarting?: boolean;
}

interface Row {
  id: TabId;
  label: string;
  count?: number;
}

export function SideNav({
  categories,
  groups,
  products,
  active,
  onSelect,
  onRestart,
  restarting,
}: Props) {
  const byGroup = (group: string): Row[] =>
    categories
      .filter((c) => c.group === group)
      .map((c) => ({ id: c.id as TabId, label: c.label, count: c.knobs.length }));

  const sections: { title: string; rows: Row[] }[] = [
    { title: "Telegram", rows: byGroup("Telegram") },
    { title: "Brain", rows: byGroup("Brain") },
    { title: "Voice", rows: byGroup("Voice") },
    { title: "Behaviour", rows: byGroup("Behaviour") },
    { title: "Machine", rows: byGroup("Machine") },
    {
      title: "Runtime — sqlite, live",
      rows: [
        { id: "groups", label: "Watched groups", count: groups },
        { id: "products", label: "Products", count: products },
        { id: "research-data", label: "Research notes", count: undefined },
      ],
    },
  ];

  return (
    <nav className="nav">
      {sections.map((s) => (
        <div key={s.title}>
          <h4>{s.title}</h4>
          {s.rows.map((r) => (
            <button
              key={r.id}
              className={active === r.id ? "on" : ""}
              onClick={() => onSelect(r.id)}
              aria-current={active === r.id}
            >
              {r.label}
              {r.count !== undefined && <span className="n">{r.count}</span>}
            </button>
          ))}
        </div>
      ))}
      <h4>Read-only</h4>
      <button className={active === "limits" ? "on" : ""} onClick={() => onSelect("limits")}>
        Machine limits
      </button>
      <div className="note">
        Settings are written straight to <b>cordis.yml</b> — validated by the same Zod schema the
        bot boots with, so a bad value dies here, not at startup. Runtime rows hit SQLite and take
        effect on the next message, no restart.
      </div>
      {onRestart && (
        <button
          className="restart-btn"
          disabled={restarting}
          onClick={onRestart}
          title="Restart the bot"
        >
          ↻ Restart bot
        </button>
      )}
    </nav>
  );
}
