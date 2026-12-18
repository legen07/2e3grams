/**
 * Authentication helper for Next.js API routes.
 *
 * Reads ADMIN_PASSWORD from the root .env file (the panel parses it manually,
 * since Bun's auto-loading applies to the bot process in the repo root, not
 * this web/ process), configures the session store, and validates the request's
 * session cookie.
 *
 * Returns null when authenticated, or a NextResponse with 401 when not.
 *
 * When ADMIN_PASSWORD is not configured, access is always allowed
 * (insecure dev mode).
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { readEnvFile } from "./envfile.ts";
import {
  configureAdminPassword,
  isAuthConfigured,
  SESSION_NAME,
  validateSession,
} from "./session.ts";
import { requireCsrf, isMutatingMethod } from "./csrf.ts";
import { audit, clientIp } from "./audit.ts";

/** Configure from .env on each request (picks up live edits). */
function configureFromEnv(): void {
  configureAdminPassword(readEnvFile().ADMIN_PASSWORD);
}

/** Call at the top of every API route handler. Returns null when authenticated.
 * Enforces CSRF on mutating methods (POST/PUT/PATCH/DELETE). */
export function requireSession(req: NextRequest): NextResponse | null {
  configureFromEnv();
  if (!isAuthConfigured()) return null;

  // CSRF protection on state-changing requests.
  const csrfErr = requireCsrf(req);
  if (csrfErr) {
    if (isMutatingMethod(req.method)) {
      audit("csrf_denied", { path: req.nextUrl.pathname }, clientIp(req));
    }
    return csrfErr;
  }

  const token = req.cookies.get(SESSION_NAME)?.value;
  if (!token || !validateSession(token)) {
    audit("auth_denied", { path: req.nextUrl.pathname }, clientIp(req));
    return NextResponse.json({ error: "authentication required" }, { status: 401 });
  }

  return null;
}
