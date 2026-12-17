/**
 * CSRF protection for the 2e3grams control panel API.
 *
 * Uses the double-submit cookie pattern:
 * - A non-HttpOnly `csrf_token` cookie is issued on login.
 * - Every mutating API request (POST/PUT/PATCH/DELETE) must include the
 *   same token in the `X-CSRF-Token` header.
 * - The server compares the header value to the cookie value.
 *
 * Since the session cookie is HttpOnly, an attacker cannot read it via
 * JavaScript, but can still send it cross-site. The custom header cannot
 * be added cross-site without CORS preflight, so this blocks forged
 * requests from malicious pages.
 *
 * GET/HEAD/OPTIONS are safe methods and are exempt.
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { SESSION_NAME } from "./session.ts";

const CSRF_COOKIE = "2e3grams_csrf";
const CSRF_HEADER = "x-csrf-token";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Returns true when the request method mutates state. */
export function isMutatingMethod(method: string): boolean {
  return MUTATING_METHODS.has(method.toUpperCase());
}

/** Cookie options for the CSRF token cookie (non-HttpOnly so JS can read it). */
export function csrfCookieOptions(token: string, path = "/"): string {
  const secure = process.env.NODE_ENV === "production";
  const parts = [
    `${CSRF_COOKIE}=${token}`,
    `Path=${path}`,
    `SameSite=Lax`,
    `Max-Age=${Math.floor(60 * 60 * 1000 / 1000)}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

/** Clear the CSRF token cookie. */
export function clearCsrfCookie(path = "/"): string {
  const secure = process.env.NODE_ENV === "production";
  const parts = [
    `${CSRF_COOKIE}=`,
    `Path=${path}`,
    `SameSite=Lax`,
    `Max-Age=0`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

/** Validate CSRF token on mutating requests. Returns null when valid,
 * or a NextResponse 403 when invalid/missing. */
export function requireCsrf(req: NextRequest): NextResponse | null {
  if (!isMutatingMethod(req.method)) return null;

  const cookieToken = req.cookies.get(CSRF_COOKIE)?.value;
  const headerToken = req.headers.get(CSRF_HEADER);

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return NextResponse.json({ error: "csrf token missing or mismatched" }, { status: 403 });
  }

  return null;
}

export { CSRF_COOKIE, CSRF_HEADER };

/** Generate a random CSRF token. */
export function generateCsrfToken(): string {
  return crypto.randomUUID();
}
