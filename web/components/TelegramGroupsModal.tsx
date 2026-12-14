"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type TelegramGroup } from "../lib/client.ts";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function TelegramGroupsModal({ open, onClose }: Props) {
  const [groups, setGroups] = useState<TelegramGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await api<{ groups: TelegramGroup[] }>("/api/telegram-groups");
      setGroups(data.groups ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "failed to load Telegram groups");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  if (!open) return null;

  return (
    <>
      <div className="modal-backdrop" onClick={onClose} />
      <div className="modal">
        <div className="modal-header">
          <h2>Telegram groups</h2>
          <button className="btn ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <p className="modal-hint">
          All dialogs in the signed-in Telegram account. Groups and channels are listed first — add
          any of them as a watched group from the Watched groups tab.
        </p>
        {loading && <p className="modal-loading">Loading…</p>}
        {error && <div className="err">✖ {error}</div>}
        {!loading && !error && (
          <table>
            <thead>
              <tr>
                <th>Group / channel</th>
                <th>Chat id</th>
                <th>Type</th>
                <th>Unread</th>
              </tr>
            </thead>
            <tbody>
              {groups.length === 0 ? (
                <tr>
                  <td colSpan={4} className="kd">
                    No dialogs found — make sure the bot is logged in and the session directory
                    matches the one the service uses.
                  </td>
                </tr>
              ) : (
                groups.map((g) => (
                  <tr key={g.chatId}>
                    <td>
                      <div className="kn">
                        {g.title ?? g.username ?? "(untitled)"}
                        {g.username && <span className="badge">@{g.username}</span>}
                      </div>
                      <div className="kd">
                        {g.type === "user"
                          ? "Private chat"
                          : g.type === "channel"
                            ? "Broadcast channel"
                            : g.type === "supergroup"
                              ? "Supergroup"
                              : g.type === "group"
                                ? "Basic group"
                                : "Unknown"}
                      </div>
                    </td>
                    <td>
                      <code>{g.chatId}</code>
                    </td>
                    <td>
                      <span className={`type-badge ${g.isChannel ? "channel" : ""}`}>
                        {g.isChannel ? "channel" : g.isGroup ? "group" : "user"}
                      </span>
                    </td>
                    <td className="val">{g.unreadCount > 0 ? String(g.unreadCount) : "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
