/**
 * Ordered, idempotent migrations for the 2e3grams SQLite schema.
 * `openDb` applies each entry exactly once, inside a transaction.
 */
export const MIGRATIONS: ReadonlyArray<[number, string]> = [
  [
    1,
    `
    CREATE TABLE IF NOT EXISTS watched_groups (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id    TEXT NOT NULL UNIQUE,
      title      TEXT,
      active     INTEGER NOT NULL DEFAULT 1,
      persona    TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT NOT NULL UNIQUE,
      blurb      TEXT NOT NULL,
      link       TEXT,
      tags       TEXT NOT NULL DEFAULT '[]',
      active     INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS memory (
      id      INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id TEXT NOT NULL,
      role    TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
      author  TEXT,
      content TEXT NOT NULL,
      ts      INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_memory_chat_ts ON memory (chat_id, ts);

    CREATE TABLE IF NOT EXISTS action_log (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id    TEXT NOT NULL,
      action     TEXT NOT NULL,
      message_id INTEGER,
      ts         INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_action_log_chat_ts ON action_log (chat_id, ts);
    `,
  ],
  [
    2,
    `
    CREATE TABLE IF NOT EXISTS research_notes (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id      TEXT NOT NULL,
      focus_key    TEXT NOT NULL,
      question     TEXT NOT NULL,
      answer       TEXT NOT NULL,
      source_url   TEXT,
      source_title TEXT,
      ts           INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_research_notes_chat_key_ts ON research_notes (chat_id, focus_key, ts);
    `,
  ],
];
