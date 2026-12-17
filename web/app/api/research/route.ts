import { NextRequest, NextResponse } from "next/server";
import { Research, db } from "../../../lib/db.ts";
import { requireSession } from "../../../lib/auth.ts";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  return NextResponse.json({ stats: Research.researchStats(db()) });
}

export async function DELETE(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const chatId = req.nextUrl.searchParams.get("chatId");
  if (!chatId) return NextResponse.json({ error: "chatId required" }, { status: 400 });
  return NextResponse.json({ removed: Research.forgetResearch(db(), chatId) });
}
