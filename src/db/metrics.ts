import type { Database } from "bun:sqlite";
import { execute, one } from "./client.ts";

export type ActionKind = "reply" | "reaction";

/** Records an action the account took (drives rate limits and metrics). */
export function logAction(
  db: Database,
  chatId: string,
  action: ActionKind,
  messageId: number | null = null,
): void {
  execute(
    db,
    "INSERT INTO action_log (chat_id, action, message_id, ts) VALUES (?, ?, ?, ?)",
    chatId,
    action,
    messageId,
    Date.now(),
  );
}

/** Counts actions in a chat since the given epoch millisecond. */
export function actionsSince(
  db: Database,
  chatId: string,
  sinceMs: number,
  action?: ActionKind,
): number {
  const row = action
    ? one<{ c: number }>(
        db,
        "SELECT COUNT(*) AS c FROM action_log WHERE chat_id = ? AND ts > ? AND action = ?",
        chatId,
        sinceMs,
        action,
      )
    : one<{ c: number }>(
        db,
        "SELECT COUNT(*) AS c FROM action_log WHERE chat_id = ? AND ts > ?",
        chatId,
        sinceMs,
      );
  return row?.c ?? 0;
}

/** Epoch millisecond of the last action in a chat, or null when there was none. */
export function lastActionAt(db: Database, chatId: string): number | null {
  const row = one<{ ts: number | null }>(
    db,
    "SELECT MAX(ts) AS ts FROM action_log WHERE chat_id = ?",
    chatId,
  );
  return row?.ts ?? null;
}
