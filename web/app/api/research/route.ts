import { NextRequest, NextResponse } from "next/server";
import { Research, db } from "../../../lib/db.ts";
import { requireSession } from "../../../lib/auth.ts";
import { audit, clientIp } from "../../../lib/audit.ts";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  // Optional pagination: ?limit=&offset=. The clamps live in researchStats,
  // so the client can only shrink the page, never disable the cap. audit #43.
  const limit = parseLimitParam(req, "limit");
  const offset = parseOffsetParam(req);
  return NextResponse.json({ stats: Research.researchStats(db(), { limit, offset }) });
}

function parseLimitParam(req: NextRequest, key: string): number | undefined {
  const raw = req.nextUrl.searchParams.get(key);
  if (raw === null) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function parseOffsetParam(req: NextRequest): number | undefined {
  const raw = req.nextUrl.searchParams.get("offset");
  if (raw === null) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export async function DELETE(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const chatId = req.nextUrl.searchParams.get("chatId");
  if (!chatId) return NextResponse.json({ error: "chatId required" }, { status: 400 });
  const removed = Research.forgetResearch(db(), chatId);
  if (removed > 0) audit("research_clear", { chatId, notes: removed }, clientIp(req));
  return NextResponse.json({ removed });
}
