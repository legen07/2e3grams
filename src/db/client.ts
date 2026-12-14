import { Database } from "bun:sqlite";
import type { SQLQueryBindings } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { applyMigrations, type SqlDb } from "./driver.ts";
import { MIGRATIONS } from "./schema.ts";

/**
 * Opens the SQLite database (creating it if missing) and applies any pending
 * migrations. Backed by Bun's built-in `bun:sqlite` — no driver dependency.
 */
export function openDb(path: string): SqlDb {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });

  const db = new Database(path, { create: true });
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  const sql = wrapBun(db);
  applyMigrations(sql, MIGRATIONS);
  return sql;
}

/** Adapts Bun's `Database` to the shared `SqlDb` facade used by the domain modules. */
export function wrapBun(db: Database): SqlDb {
  return {
    all<T>(sql: string, ...params: (string | number | null)[]): T[] {
      return db.query<T, SQLQueryBindings[]>(sql).all(...params);
    },
    one<T>(sql: string, ...params: (string | number | null)[]): T | null {
      return db.query<T, SQLQueryBindings[]>(sql).get(...params) ?? null;
    },
    run(sql: string, ...params: (string | number | null)[]) {
      return db.query<unknown, SQLQueryBindings[]>(sql).run(...params);
    },
    exec(sql: string): void {
      db.exec(sql);
    },
    transaction(fn: () => void): () => void {
      return db.transaction(fn);
    },
    close(): void {
      db.close();
    },
  };
}

export { all, execute, one } from "./driver.ts";
