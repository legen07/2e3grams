import type { Database } from "bun:sqlite";
import { all, execute, one } from "./client.ts";

export interface WatchedGroup {
  id: number;
  chatId: string;
  title: string | null;
  active: boolean;
  persona: string | null;
  createdAt: string;
}

interface GroupRow {
  id: number;
  chat_id: string;
  title: string | null;
  active: number;
  persona: string | null;
  created_at: string;
}

function toGroup(row: GroupRow): WatchedGroup {
  return {
    id: row.id,
    chatId: row.chat_id,
    title: row.title,
    active: row.active === 1,
    persona: row.persona,
    createdAt: row.created_at,
  };
}

export function listGroups(db: Database, opts: { activeOnly?: boolean } = {}): WatchedGroup[] {
  const sql = opts.activeOnly
    ? "SELECT * FROM watched_groups WHERE active = 1 ORDER BY id"
    : "SELECT * FROM watched_groups ORDER BY id";
  return all<GroupRow>(db, sql).map(toGroup);
}

export function findGroup(db: Database, chatId: string): WatchedGroup | null {
  const row = one<GroupRow>(db, "SELECT * FROM watched_groups WHERE chat_id = ?", chatId);
  return row ? toGroup(row) : null;
}

export function addGroup(
  db: Database,
  chatId: string,
  title: string | null = null,
  persona: string | null = null,
): WatchedGroup {
  const row = one<GroupRow>(
    db,
    "INSERT INTO watched_groups (chat_id, title, persona) VALUES (?, ?, ?) RETURNING *",
    chatId,
    title,
    persona,
  );
  if (!row) throw new Error(`failed to insert watched group ${chatId}`);
  return toGroup(row);
}

export function removeGroup(db: Database, chatId: string): boolean {
  return execute(db, "DELETE FROM watched_groups WHERE chat_id = ?", chatId).changes > 0;
}

export function setGroupActive(db: Database, chatId: string, active: boolean): boolean {
  return (
    execute(db, "UPDATE watched_groups SET active = ? WHERE chat_id = ?", active ? 1 : 0, chatId)
      .changes > 0
  );
}
