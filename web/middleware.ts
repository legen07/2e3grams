import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { SESSION_NAME } from "./lib/session.ts";

const PUBLIC_PATHS = ["/login", "/api/login", "/api/logout"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/_next")) return NextResponse.next();

  // Public paths never require a session.
  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next();

  // All other pages and API routes require a valid session cookie.
  // Login route (Node runtime) handles dev mode (no ADMIN_PASSWORD → accept any).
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
