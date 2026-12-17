/**
 * Session management for the 2e3grams control panel.
 *
 * The panel is localhost-only and single-operator. A session is a random
 * token issued after verifying ADMIN_PASSWORD, stored in an HttpOnly cookie
 * and validated against an in-memory map with a sliding expiry.
 *
 * This is intentionally simple: no database, no external auth provider, no
 * JWT dependencies. The operator sets ADMIN_PASSWORD in .env and logs in once
 * per browser session.
 *
 * This module is a pure session store — it does not read .env itself (the
 * middleware runs in the Edge Runtime where node:fs is unavailable).
 * Configuration happens in auth.ts (Node.js API routes) and the login route.
 */

const SESSION_NAME = "2e3grams_session";
const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour

interface Session {
  createdAt: number;
  lastAccessedAt: number;
}

/** In-memory session store. One process = one panel instance. */
const sessions = new Map<string, Session>();

/** Configured admin password (raw, in memory only). Null when not configured. */
let configuredPassword: string | null = null;

/** Configure the admin password. Called by auth.ts and the login route. */
export function configureAdminPassword(password: string | undefined): void {
  configuredPassword = password ?? null;
}

/** Returns true when an admin password has been configured. */
export function isAuthConfigured(): boolean {
  return configuredPassword !== null;
}

/** Verify a candidate password against the configured one. */
export function verifyAdminPassword(candidate: string): boolean {
  if (!configuredPassword) return false;
  return candidate === configuredPassword;
}

/** Issue a new session token and record its creation time. */
export function createSession(): string {
  const token = crypto.randomUUID();
  const now = Date.now();
  sessions.set(token, { createdAt: now, lastAccessedAt: now });
  return token;
}

/** Validate a session token. Returns true and refreshes lastAccessedAt when valid. */
export function validateSession(token: string): boolean {
  const session = sessions.get(token);
  if (!session) return false;
  const now = Date.now();
  if (now - session.createdAt > SESSION_TTL_MS) {
    sessions.delete(token);
    return false;
  }
  session.lastAccessedAt = now;
  return true;
}

/** Remove a session token (logout). */
export function destroySession(token: string): void {
  sessions.delete(token);
}

/** Cookie options for the session cookie. */
export function sessionCookieOptions(token: string, path = "/"): string {
  const secure = process.env.NODE_ENV === "production";
  const parts = [
    `${SESSION_NAME}=${token}`,
    `Path=${path}`,
    `HttpOnly`,
    `SameSite=Lax`,
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

/** Clear the session cookie. */
export function clearSessionCookie(path = "/"): string {
  const secure = process.env.NODE_ENV === "production";
  const parts = [
    `${SESSION_NAME}=`,
    `Path=${path}`,
    `HttpOnly`,
    `SameSite=Lax`,
    `Max-Age=0`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export { SESSION_NAME };
