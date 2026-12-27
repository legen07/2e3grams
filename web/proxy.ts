import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { SESSION_NAME } from "./lib/session.ts";

const PUBLIC_PATHS = ["/login", "/api/login", "/api/logout"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/_next")) return NextResponse.next();

  // Public paths never require a session.
  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next();

  // API routes handle authentication themselves via requireSession() and
  // return a proper 401 JSON response — the client layer turns that into a
  // /login redirect. Do not redirect API calls here, or they would receive
  // an HTML login page instead of JSON.
  if (pathname.startsWith("/api/")) return NextResponse.next();

  // All page routes require a valid session cookie.
  const token = request.cookies.get(SESSION_NAME)?.value;
  if (!token) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  // Skip Next internals and public assets (self-hosted fonts) — they carry no
  // data and must render on the login page too.
  matcher: ["/((?!_next|fonts).*)"],
};
