import { NextRequest, NextResponse } from "next/server";
import { configureAdminPassword, createSession, verifyAdminPassword, sessionCookieOptions } from "../../../lib/session.ts";
import { readEnvFile } from "../../../lib/envfile.ts";
import { generateCsrfToken, csrfCookieOptions } from "../../../lib/csrf.ts";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  configureAdminPassword(readEnvFile().ADMIN_PASSWORD);

  const body = (await req.json().catch(() => ({}))) as { password?: string };
  if (!body.password) {
    return NextResponse.json({ error: "password required" }, { status: 400 });
  }

  if (!verifyAdminPassword(body.password)) {
    return NextResponse.json({ error: "invalid password" }, { status: 401 });
  }

  const token = createSession();
  const csrfToken = generateCsrfToken();
  const res = NextResponse.json({ ok: true });
  res.headers.set("Set-Cookie", sessionCookieOptions());
  res.headers.append("Set-Cookie", csrfCookieOptions(csrfToken));
  return res;
}
