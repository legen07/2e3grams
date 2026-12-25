import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";

export type LogLevel = "debug" | "info" | "warn" | "error";

const RANK: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const COLOR: Record<LogLevel, string> = {
  debug: "\x1b[90m", // gray
  info: "\x1b[36m", // cyan
  warn: "\x1b[33m", // yellow
  error: "\x1b[31m", // red
};
const RESET = "\x1b[0m";

let currentRank = RANK.info;

export function setLogLevel(level: LogLevel): void {
  currentRank = RANK[level];
}

/** Optional file mirror, set via setLogFile() from the loaded config (LOG_FILE). */
let logFile = "";
let logDirEnsured = false;
let logPathResolved = false;
let logPath = "";

/** Points the file mirror at a path (relative to the repo root); "" disables it. */
export function setLogFile(path: string): void {
  logFile = path.trim();
  logPathResolved = false;
}

function appendFile(line: string): void {
  if (!logFile) return;
  try {
    if (!logPathResolved) {
      logPath = isAbsolute(logFile) ? logFile : resolve(process.cwd(), logFile);
      mkdirSync(dirname(logPath), { recursive: true });
      logPathResolved = true;
      logDirEnsured = true;
    }
    appendFileSync(logPath, `${line}\n`);
  } catch {
    // The file mirror must never break the service — stdout is still served.
  }
  if (!logDirEnsured) logDirEnsured = true;
}

function write(level: LogLevel, message: unknown, extra?: unknown): void {
  if (RANK[level] < currentRank) return;
  const stamp = new Date().toISOString();
  const tag = `${COLOR[level]}${level.toUpperCase().padEnd(5)}${RESET}`;
  const body = extra === undefined ? message : `${String(message)} ${JSON.stringify(extra)}`;
  const stream = level === "error" || level === "warn" ? process.stderr : process.stdout;
  const line = `${stamp} ${tag} ${body}`;
  stream.write(`${line}\n`);
  appendFile(`${stamp} ${level.toUpperCase().padEnd(5)} ${body}`);
}

/**
 * Tiny zero-dependency logger. One line per event, structured `extra`
 * serialized inline so flushed output stays greppable. Entry points call
 * setLogFile(config.LOG_FILE) to mirror every line into a file (the web
 * panel tails it).
 */
export const log = {
  debug: (message: unknown, extra?: unknown) => write("debug", message, extra),
  info: (message: unknown, extra?: unknown) => write("info", message, extra),
  warn: (message: unknown, extra?: unknown) => write("warn", message, extra),
  error: (message: unknown, extra?: unknown) => write("error", message, extra),
};
