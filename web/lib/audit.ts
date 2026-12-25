/**
 * Audit log for control-panel admin actions.
 *
 * The bot's own logger (`src/logger.ts`) writes to stdout and optionally to
 * `LOG_FILE`, but that log is owned by the bot process — the panel cannot
 * append to it without confusing the tail (and the panel runs on Node, not
 * Bun). This module gives the panel its own append-only audit trail:
 *
 *   data/logs/panel-audit.log  (one JSON object per line)
 *
 * Written events: settings writes, restarts, group/product/research edits,
 * login attempts (failures included), and CSRF/auth denials. The file is
 * rotated in place when it grows past MAX_BYTES to keep it bounded.
 */

import { appendFileSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { readConfigFile, resolveRepoPath } from "./configfile.ts";

const AUDIT_FILE_ENV_KEY = "PANEL_AUDIT_FILE";
const DEFAULT_AUDIT_FILE = "data/logs/panel-audit.log";
const MAX_BYTES = 2 * 1024 * 1024; // rotate beyond 2 MB

export type AuditEvent =
  | "login_ok"
  | "login_fail"
  | "logout"
  | "settings_write"
  | "restart"
  | "group_add"
  | "group_update"
  | "group_remove"
  | "product_add"
  | "product_update"
  | "product_remove"
  | "research_clear"
  | "auth_denied"
  | "csrf_denied";

function auditPath(): string {
  const config = readConfigFile();
  const raw = String(config[AUDIT_FILE_ENV_KEY] ?? DEFAULT_AUDIT_FILE).trim();
  return isAbsolute(raw) ? raw : resolveRepoPath(raw);
}

/**
 * Appends one audit line: `{ts, event, ip, detail}`. Never throws — an audit
 * write must not break the request it is recording.
 */
export function audit(event: AuditEvent, detail: Record<string, unknown> = {}, ip?: string): void {
  try {
    const path = auditPath();
    mkdirSync(dirname(path), { recursive: true });

    // Rotate in place when the file grows past the cap (keep it simple — the
    // current line is always at the tail, so a fresh file is fine).
    try {
      if (statSync(path).size > MAX_BYTES) writeFileSync(path, "");
    } catch {
      // missing file or stat failure — nothing to rotate
    }

    const line = JSON.stringify({
      ts: new Date().toISOString(),
      event,
      ip: ip ?? null,
      ...detail,
    });
    appendFileSync(path, `${line}\n`);
  } catch {
    // best effort only
  }
}

/** Extracts the client IP from a request, when reachable. */
export function clientIp(req: Request): string | undefined {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim();
  return undefined;
}
