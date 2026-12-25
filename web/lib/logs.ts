import { existsSync, readFileSync, statSync } from "node:fs";
import { readConfigFile, resolveRepoPath } from "./configfile.ts";

export interface LogLine {
  ts: string;
  level: "DEBUG" | "INFO" | "WARN" | "ERROR";
  message: string;
}

export interface LogFileStatus {
  path: string | null;
  lines: LogLine[];
  size: number | null;
  mtime: number | null;
  enabled: boolean;
}

const PATTERN = /^(\S+)\s+(DEBUG|INFO|WARN|ERROR)\s+(.*)$/;

/** Hard cap on how many lines a single tail can return. audit #43. */
const TAIL_MAX = 500;
/** Default tail size when the caller asks for nothing (or asks for garbage). */
const TAIL_DEFAULT = 200;

function parse(line: string): LogLine | null {
  const m = PATTERN.exec(line);
  if (!m) return null;
  return { ts: m[1]!, level: m[2] as LogLine["level"], message: m[3]! };
}

/**
 * Bounds a requested line count to [1, TAIL_MAX]. Invalid values (unset,
 * non-finite, zero, negative) fall back to TAIL_DEFAULT.
 */
function clampTailLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit) || limit < 1) return TAIL_DEFAULT;
  return Math.min(Math.floor(limit), TAIL_MAX);
}

/**
 * Tails the bot's log file. The logger appends to it only when LOG_FILE is
 * set (default data/logs/2e3grams.log); until the bot is restarted with a
 * change, the file may not exist yet — callers show an honest notice instead.
 *
 * The line count is bounded server-side: the caller can shrink it, never
 * remove the cap. audit #43.
 */
export function tailLog(limit?: number): LogFileStatus {
  const config = readConfigFile();
  const raw = String(config.LOG_FILE ?? "data/logs/2e3grams.log").trim();
  if (!raw) return { path: null, lines: [], size: null, mtime: null, enabled: false };
  const path = resolveRepoPath(raw);
  if (!existsSync(path)) {
    return { path, lines: [], size: null, mtime: null, enabled: false };
  }
  const text = readFileSync(path, "utf8");
  const lines = text.split("\n").filter(Boolean).slice(-clampTailLimit(limit));
  const st = statSync(path);
  return {
    path,
    size: st.size,
    mtime: st.mtimeMs,
    enabled: true,
    lines: lines
      .map(parse)
      .filter((l): l is LogLine => l !== null)
      .reverse(),
  };
}
