import { join, resolve } from "node:path";
import type { ConfigValue } from "../../src/configfile.ts";
import {
  readConfigFile as readConfigFileIn,
  writeConfigFile as writeConfigFileIn,
} from "../../src/configfile.ts";
import { migrateLegacyDotEnv } from "../../src/config.ts";

export type { ConfigValue };

/**
 * The bot lives one directory up from this package. Everything here reads and
 * writes ITS cordis.yml — the web panel is a UI over the bot's own config
 * file, sharing the bot's config module instead of reparsing it (the panel
 * runs on Node from web/, so no dotenv is auto-loaded here).
 */
export const repoRoot = resolve(process.cwd(), "..");

/**
 * Reads the bot's config. Also performs the one-time legacy .env migration,
 * so the panel keeps working the moment the repo is upgraded in place.
 */
export function readConfigFile(): Record<string, ConfigValue> {
  migrateLegacyDotEnv(repoRoot);
  return readConfigFileIn(/*turbopackIgnore: true*/ repoRoot);
}

/** Merges updates into the bot's cordis.yml, comments and order preserved. */
export function writeConfigFile(updates: Record<string, ConfigValue>): void {
  writeConfigFileIn(updates, /*turbopackIgnore: true*/ repoRoot);
}

/**
 * Resolves a path from cordis.yml (db_path, log_file, session_dir) against the
 * repo.
 *
 * The join is dynamic — the value only exists at request time, when the panel
 * reads the bot's config — so Turbopack cannot statically scope it and would
 * trace the whole project into the server output. That tracing is exactly what
 * we do NOT want (a ballooning standalone bundle); the filesystem access
 * itself is intentional, so the call is opted out of the tracer instead.
 */
export function resolveRepoPath(p: string): string {
  if (!p || p === ":memory:") return p;
  return p.startsWith("/") ? p : join(/*turbopackIgnore: true*/ repoRoot, p);
}
