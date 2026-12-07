import type { Database } from "bun:sqlite";
import { all, execute } from "./client.ts";

export type MemoryRole = "user" | "assistant" | "system";

export interface MemoryEntry {
  id: number;
  chatId: string;
  role: MemoryRole;
  author: string | null;
  content: string;
  ts: number;
}

interface MemoryRow {
  id: number;
  chat_id: string;
  role: MemoryRole;
  author: string | null;
  content: string;
  ts: number;
}

function toMemory(row: MemoryRow): MemoryEntry {
  return {
    id: row.id,
    chatId: row.chat_id,
    role: row.role,
    author: row.author,
    content: row.content,
    ts: row.ts,
  };
}

/** Appends one message of a conversation to the group's memory. */
export function remember(
  db: Database,
  chatId: string,
  role: MemoryRole,
  content: string,
  author: string | null = null,
): void {
  execute(
    db,
    "INSERT INTO memory (chat_id, role, author, content, ts) VALUES (?, ?, ?, ?, ?)",
    chatId,
    role,
    author,
    content,
    Date.now(),
  );
}

/** Returns the most recent entries for a chat, oldest first. */
export function recentMemory(db: Database, chatId: string, limit = 20): MemoryEntry[] {
  const rows = all<MemoryRow>(
    db,
    "SELECT * FROM memory WHERE chat_id = ? ORDER BY ts DESC, id DESC LIMIT ?",
    chatId,
    limit,
  );
  return rows.reverse().map(toMemory);
}

/** Wipes a chat's memory. Returns the number of removed entries. */
export function forgetChat(db: Database, chatId: string): number {
  return execute(db, "DELETE FROM memory WHERE chat_id = ?", chatId).changes;
}
