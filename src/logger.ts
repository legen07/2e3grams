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

function write(level: LogLevel, message: unknown, extra?: unknown): void {
  if (RANK[level] < currentRank) return;
  const stamp = new Date().toISOString();
  const tag = `${COLOR[level]}${level.toUpperCase().padEnd(5)}${RESET}`;
  const body = extra === undefined ? message : `${String(message)} ${JSON.stringify(extra)}`;
  const stream = level === "error" || level === "warn" ? process.stderr : process.stdout;
  stream.write(`${stamp} ${tag} ${body}\n`);
}

/**
 * Tiny zero-dependency logger. One line per event, structured `extra`
 * serialized inline so flushed output stays greppable.
 */
export const log = {
  debug: (message: unknown, extra?: unknown) => write("debug", message, extra),
  info: (message: unknown, extra?: unknown) => write("info", message, extra),
  warn: (message: unknown, extra?: unknown) => write("warn", message, extra),
  error: (message: unknown, extra?: unknown) => write("error", message, extra),
};
