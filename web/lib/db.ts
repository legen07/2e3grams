import { openDb } from "./sqlite.ts";
import { all, execute, one, type SqlDb } from "../../src/db/driver.ts";
import * as groups from "../../src/db/groups.ts";
import * as products from "../../src/db/products.ts";
import * as research from "../../src/db/research.ts";
import * as metrics from "../../src/db/metrics.ts";
import { readConfigFile, resolveRepoPath } from "./configfile.ts";

/**
 * One shared SQLite handle for the panel, opened on Node's `node:sqlite`.
 * The bot holds the same file under `bun:sqlite` — WAL mode (set by openDb)
 * lets the two processes coexist.
 */
let cached: SqlDb | null = null;

export function db(): SqlDb {
  if (!cached) {
    const config = readConfigFile();
    const path = resolveRepoPath(String(config.DB_PATH ?? "data/2e3grams.sqlite"));
    cached = openDb(path);
  }
  return cached;
}

export const Groups = groups;
export const Products = products;
export const Research = research;
export const Metrics = metrics;
export { all, execute, one };

export interface ActionRow {
  chat_id: string;
  action: string;
  message_id: number | null;
  ts: number;
}

/** Recent counted actions across every group, newest first. */
export function recentActions(limit = 40): ActionRow[] {
  return all<ActionRow>(
    db(),
    "SELECT chat_id, action, message_id, ts FROM action_log ORDER BY ts DESC, id DESC LIMIT ?",
    limit,
  );
}

/** Counted actions today (since midnight UTC), for the masthead stat. */
export function actionsToday(): number {
  const start =
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) / 1000;
  return (
    one<{ n: number }>(db(), "SELECT COUNT(*) AS n FROM action_log WHERE ts >= ?", start * 1000)
      ?.n ?? 0
  );
}
