import { existsSync, readFileSync, statSync } from "node:fs";
import { readEnvFile, resolveRepoPath } from "./envfile.ts";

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

function parse(line: string): LogLine | null {
  const m = PATTERN.exec(line);
  if (!m) return null;
  return { ts: m[1]!, level: m[2] as LogLine["level"], message: m[3]! };
}

/**
 * Tails the bot's log file. The logger appends to it only when LOG_FILE is
 * set (default data/logs/2e3grams.log); until the bot is restarted with a
 * change, the file may not exist yet — callers show an honest notice instead.
 */
export function tailLog(limit = 200): LogFileStatus {
  const env = readEnvFile();
  const raw = (env.LOG_FILE ?? "data/logs/2e3grams.log").trim();
  if (!raw) return { path: null, lines: [], size: null, mtime: null, enabled: false };
  const path = resolveRepoPath(raw);
  if (!existsSync(path)) {
    return { path, lines: [], size: null, mtime: null, enabled: false };
  }
  const text = readFileSync(path, "utf8");
  const lines = text.split("\n").filter(Boolean).slice(-limit);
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
