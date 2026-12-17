import { NextRequest, NextResponse } from "next/server";
import { configureAdminPassword, createSession, verifyAdminPassword, sessionCookieOptions } from "../../../lib/session.ts";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  configureAdminPassword(process.env.ADMIN_PASSWORD);

  const body = (await req.json().catch(() => ({}))) as { password?: string };
  if (!body.password) {
    return NextResponse.json({ error: "password required" }, { status: 400 });
  }

  if (!verifyAdminPassword(body.password)) {
    return NextResponse.json({ error: "invalid password" }, { status: 401 });
  }

  const token = createSession();
  const res = NextResponse.json({ ok: true });
  res.headers.set("Set-Cookie", sessionCookieOptions());
  return res;
}
