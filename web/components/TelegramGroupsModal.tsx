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
  const [copied, setCopied] = useState<string | null>(null);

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

  const copyChatId = async (chatId: string) => {
    try {
      await navigator.clipboard.writeText(chatId);
      setCopied(chatId);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // clipboard write failed — best effort
    }
  };

  if (!open) return null;

  return (
    <>
      <div className={`modal-backdrop ${open ? "open" : ""}`} onClick={onClose} />
      <div className={`modal ${open ? "open" : ""}`}>
        <div className="modal-card">
          <div className="modal-header">
            <h2>Telegram groups</h2>
            <button className="btn ghost" onClick={onClose}>
              Close
            </button>
          </div>
          <p className="modal-hint">
            All groups in the signed-in Telegram account. Channels, bots and private
            chats are not shown. Click a row to copy its chat id.
          </p>
          <div className="modal-list">
            {loading && <p className="modal-loading">Loading…</p>}
            {error && <div className="err">✖ {error}</div>}
            {!loading && !error && (
              <table>
                <thead>
                  <tr>
                    <th>Group</th>
                    <th>Chat id</th>
                    <th>Type</th>
                    <th>Unread</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="kd">
                        No groups found — make sure the bot is logged in and the
                        session directory matches the one the service uses.
                      </td>
                    </tr>
                  ) : (
                    groups.map((g) => (
                      <tr
                        key={g.chatId}
                        className="clickable"
                        onClick={() => void copyChatId(g.chatId)}
                      >
                        <td>
                          <div className="kn">
                            {g.title ?? g.username ?? "(untitled)"}
                            {g.username && <span className="badge">@{g.username}</span>}
                          </div>
                          <div className="kd">
                            {g.type === "supergroup" ? "Supergroup" : "Group"}
                          </div>
                        </td>
                        <td>
                          <div className="chat-cell">
                            <code>{g.chatId}</code>
                            {copied === g.chatId && <span className="saved">copied</span>}
                          </div>
                        </td>
                        <td>
                          <span className="type-badge group">{g.type}</span>
                        </td>
                        <td className="val">{g.unreadCount > 0 ? String(g.unreadCount) : "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
