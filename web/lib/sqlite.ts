import { DatabaseSync } from "node:sqlite";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";
// The facade + shared migrations live with the bot — one schema, two runtimes.
import { applyMigrations, type SqlDb } from "../../src/db/driver.ts";
import { MIGRATIONS } from "../../src/db/schema.ts";

/**
 * Opens the SQLite file (creating it if missing) and applies any pending
 * migrations, on Node's built-in `node:sqlite`. The bot holds the same file
 * under `bun:sqlite` — WAL mode lets both processes coexist.
 *
 * Integer columns read back as `number` here (the `safeIntegers` default),
 * matching the bot's `bun:sqlite` rows exactly.
 */
export function openDb(path: string): SqlDb {
  const raw: NodeDatabaseSync = new DatabaseSync(path);
  raw.exec("PRAGMA journal_mode = WAL");
  raw.exec("PRAGMA foreign_keys = ON");
  const sql = wrapNode(raw);
  applyMigrations(sql, MIGRATIONS);
  return sql;
}

/** Adapts Node's `DatabaseSync` to the shared `SqlDb` facade. */
function wrapNode(raw: NodeDatabaseSync): SqlDb {
  return {
    all<T>(sql: string, ...params: (string | number | null)[]): T[] {
      return raw.prepare(sql).all(...params) as unknown as T[];
    },
    one<T>(sql: string, ...params: (string | number | null)[]): T | null {
      const row = raw.prepare(sql).get(...params);
      return (row ?? null) as unknown as T | null;
    },
    run(sql: string, ...params: (string | number | null)[]): { changes: number } {
      // `safeIntegers` is off, so `changes` is a number at runtime.
      return raw.prepare(sql).run(...params) as unknown as { changes: number };
    },
    exec(sql: string): void {
      raw.exec(sql);
    },
    // Node's `DatabaseSync` has no transaction helper (that's a bun:sqlite
    // convenience) — BEGIN/COMMIT with a rollback on error, same contract.
    transaction(fn: () => void): () => void {
      return () => {
        raw.prepare("BEGIN").run();
        try {
          fn();
        } catch (err) {
          raw.prepare("ROLLBACK").run();
          throw err;
        }
        raw.prepare("COMMIT").run();
      };
    },
    close(): void {
      raw.close();
    },
  };
}
