import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * The bot lives one directory up from this package. Everything here reads and
 * writes ITS .env — the web panel is a UI over the bot's own config file.
 * (Bun loads .env from cwd, which is web/ here, so we parse the file by hand.)
 */
export const repoRoot = resolve(process.cwd(), "..");

export function envPath(): string {
  return join(repoRoot, ".env");
}

/** Parses .env into a flat record. Comments and blanks are skipped. */
export function readEnvFile(): Record<string, string> {
  if (!existsSync(envPath())) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(envPath(), "utf8").split("\n")) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !m[1].startsWith("#")) out[m[1]] = m[2];
  }
  return out;
}

/**
 * Resolves a path from .env (DB_PATH, LOG_FILE, SESSION_DIR) against the repo.
 *
 * The join is dynamic — the value only exists at request time, when the panel
 * reads the bot's .env — so Turbopack cannot statically scope it and would
 * trace the whole project into the server output. That tracing is exactly what
 * we do NOT want (a ballooning standalone bundle); the filesystem access itself
 * is intentional, so the call is opted out of the tracer instead.
 */
export function resolveRepoPath(p: string): string {
  if (!p || p === ":memory:") return p;
  return p.startsWith("/") ? p : join(/*turbopackIgnore: true*/ repoRoot, p);
}

/** Rewrites .env updating the given keys; comments, order and all other keys survive. */
export function writeEnvFile(updates: Record<string, string>): void {
  const path = envPath();
  const lines = existsSync(path) ? readFileSync(path, "utf8").split("\n") : [];
  const remaining: Record<string, string> = { ...updates };
  const next = lines.map((line) => {
    const m = /^(\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*=\s*)(.*)$/.exec(line);
    if (!m || !(m[2] in remaining)) return line;
    const value = remaining[m[2]];
    delete remaining[m[2]];
    return `${m[1]}${m[2]}${m[3]}${value}`;
  });
  for (const [key, value] of Object.entries(remaining)) next.push(`${key}=${value}`);
  writeFileSync(path, next.join("\n") + "\n");
}
