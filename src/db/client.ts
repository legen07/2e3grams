import { Database } from "bun:sqlite";
import type { SQLQueryBindings } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { MIGRATIONS } from "./schema.ts";

/**
 * Opens the SQLite database (creating it if missing) and applies any pending
 * migrations. Backed by Bun's built-in `bun:sqlite` — no driver dependency.
 */
export function openDb(path: string): Database {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });

  const db = new Database(path, { create: true });
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  applyMigrations(db);
  return db;
}

/** Returns all rows. `Database.query` takes two type arguments — this hides that. */
export function all<T>(db: Database, sql: string, ...params: SQLQueryBindings[]): T[] {
  return db.query<T, SQLQueryBindings[]>(sql).all(...params);
}

/** Returns the first row or null. */
export function one<T>(db: Database, sql: string, ...params: SQLQueryBindings[]): T | null {
  return db.query<T, SQLQueryBindings[]>(sql).get(...params);
}

/** Runs a statement, returning change counts. */
export function execute(db: Database, sql: string, ...params: SQLQueryBindings[]) {
  return db.query<unknown, SQLQueryBindings[]>(sql).run(...params);
}

function applyMigrations(db: Database): void {
  db.exec("CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY)");

  const row = one<{ v: number }>(db, "SELECT COALESCE(MAX(version), 0) AS v FROM schema_version");
  const applied = row?.v ?? 0;

  for (const [version, sql] of MIGRATIONS) {
    if (version <= applied) continue;
    const migrate = db.transaction(() => {
      db.exec(sql);
      execute(db, "INSERT INTO schema_version (version) VALUES (?)", version);
    });
    migrate();
  }
}
