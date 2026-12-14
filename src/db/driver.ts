/**
 * Driver-agnostic SQLite facade.
 *
 * The bot runs on Bun (`bun:sqlite`); the web panel runs on Node (`node:sqlite`).
 * Both are thin adapters around this interface, and both apply the same migrations
 * from `./schema.ts` over the same file — one schema, two runtimes.
 */

/** Column values we ever bind. Booleans/objects are never written by this codebase. */
export type SqlParam = string | number | null;

/**
 * The slice of the SQLite API the shared domain modules need.
 * `bun:sqlite.Database` is wrapped in `client.ts`; Node's `DatabaseSync` in
 * `web/lib/sqlite.ts`.
 */
export interface SqlDb {
  /** All rows as plain objects. */
  all<T>(sql: string, ...params: SqlParam[]): T[];
  /** First row, or null when the statement matches nothing. */
  one<T>(sql: string, ...params: SqlParam[]): T | null;
  /** Execute a write. Returns the driver's result (read `changes`). */
  run(sql: string, ...params: SqlParam[]): { changes: number };
  /** Run a batch of statements (DDL, PRAGMAs). */
  exec(sql: string): void;
  /** Wrap `fn` in BEGIN/COMMIT; returns a zero-arg runner. */
  transaction(fn: () => void): () => void;
  /** Close the underlying handle. */
  close(): void;
}

/** Returns all rows. */
export function all<T>(db: SqlDb, sql: string, ...params: SqlParam[]): T[] {
  return db.all<T>(sql, ...params);
}

/** Returns the first row or null. */
export function one<T>(db: SqlDb, sql: string, ...params: SqlParam[]): T | null {
  return db.one<T>(sql, ...params);
}

/** Runs a statement, returning the driver's result (read `.changes`). */
export function execute(db: SqlDb, sql: string, ...params: SqlParam[]) {
  return db.run(sql, ...params);
}

/**
 * Applies every pending migration from `MIGRATIONS` in a transaction.
 * Imported by both drivers — the schema has one source of truth.
 */
export function applyMigrations(db: SqlDb, migrations: ReadonlyArray<[number, string]>): void {
  db.exec("CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY)");

  const row = one<{ v: number }>(db, "SELECT COALESCE(MAX(version), 0) AS v FROM schema_version");
  const applied = row?.v ?? 0;

  for (const [version, sql] of migrations) {
    if (version <= applied) continue;
    const migrate = db.transaction(() => {
      db.exec(sql);
      execute(db, "INSERT INTO schema_version (version) VALUES (?)", version);
    });
    migrate();
  }
}
