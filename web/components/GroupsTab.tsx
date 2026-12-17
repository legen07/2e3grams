"use client";

import { useState } from "react";
import { api, type WatchedGroup } from "../lib/client.ts";

interface Props {
  groups: WatchedGroup[];
  onChanged: () => void;
}

export function GroupsTab({ groups, onChanged }: Props) {
  const [chatId, setChatId] = useState("");
  const [title, setTitle] = useState("");
  const [persona, setPersona] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});

  const add = async () => {
    setError(null);
    try {
      await api("/api/groups", {
        method: "POST",
        body: JSON.stringify({ chatId, title, persona }),
      });
      setChatId("");
      setTitle("");
      setPersona("");
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div>
      <div className="sec-k">
        Watched groups <span>/</span> live
      </div>
      <p className="sec-d">
        Stored in SQLite. Adding or pausing a group takes effect on the next message — no restart.
        The persona hint is injected into the planner prompt for this group only.
      </p>
      <div className="data-form">
        <div className="fld">
          <label htmlFor="g-chat">Chat id</label>
          <input
            id="g-chat"
            className="txt"
            placeholder="-1001234567890"
            value={chatId}
            onChange={(e) => setChatId(e.target.value)}
          />
        </div>
        <div className="fld">
          <label htmlFor="g-title">Title</label>
          <input
            id="g-title"
            className="txt"
            placeholder="optional"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="fld" style={{ flex: 2 }}>
          <label htmlFor="g-persona">Focus / persona hint</label>
          <input
            id="g-persona"
            className="txt"
            placeholder="optional — e.g. founders building tools for local markets"
            value={persona}
            onChange={(e) => setPersona(e.target.value)}
          />
        </div>
        <div className="actions">
          <button className="btn" disabled={!chatId.trim()} onClick={add}>
            Add group
          </button>
        </div>
      </div>
      {error && <div className="err">✖ {error}</div>}
      <table>
        <thead>
          <tr>
            <th>Group</th>
            <th>Focus</th>
            <th>State</th>
          </tr>
        </thead>
        <tbody>
          {groups.length === 0 ? (
            <tr>
              <td colSpan={3} className="kd">
                No groups yet — run <code>bun run smoke</code> with LOG_LEVEL=debug to find chat
                ids, then add one above.
              </td>
            </tr>
          ) : (
            groups.map((g) => (
              <tr key={g.id}>
                <td>
                  <div className="kn">{g.title ?? "(untitled)"}</div>
                  <div className="kd">
                    <code>{g.chatId}</code>
                  </div>
                </td>
                <td>
                  <PersonaCell group={g} onChanged={onChanged} />
                </td>
                <td>
                  <div className="row-actions">
                    <button
                      className={`mini ${g.active ? "on" : ""}`}
                      onClick={() =>
                        api("/api/groups", {
                          method: "PATCH",
                          body: JSON.stringify({ chatId: g.chatId, active: !g.active }),
                        })
                          .then(onChanged)
                          .catch((err) => {
                            setRowError((r) => ({
                              ...r,
                              [g.chatId]:
                                err instanceof Error ? err.message : String(err),
                            }));
                            setTimeout(() => {
                              setRowError((r) => {
                                const next = { ...r };
                                delete next[g.chatId];
                                return next;
                              });
                            }, 5000);
                          })
                      }
                    >
                      {g.active ? "active" : "paused"}
                    </button>
                    <button
                      className="mini danger"
                      onClick={() =>
                        api(`/api/groups?chatId=${encodeURIComponent(g.chatId)}`, {
                          method: "DELETE",
                        })
                          .then(onChanged)
                          .catch((err) => {
                            setRowError((r) => ({
                              ...r,
                              [g.chatId]:
                                err instanceof Error ? err.message : String(err),
                            }));
                            setTimeout(() => {
                              setRowError((r) => {
                                const next = { ...r };
                                delete next[g.chatId];
                                return next;
                              });
                            }, 5000);
                          })
                      }
                    >
                      Remove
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

function PersonaCell({ group, onChanged }: { group: WatchedGroup; onChanged: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const value = draft ?? group.persona ?? "";
  return (
    <div style={{ position: "relative" }}>
      <input
        className="txt"
        placeholder="no focus hint"
        value={value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== null && draft !== (group.persona ?? "")) {
            api("/api/groups", {
              method: "PATCH",
              body: JSON.stringify({ chatId: group.chatId, persona: draft || null }),
            })
              .then(onChanged)
              .catch((err) => {
                setError(err instanceof Error ? err.message : String(err));
              });
          }
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
      {error && <div className="err">✖ {error}</div>}
    </div>
  );
}
