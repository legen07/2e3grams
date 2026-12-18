import { NextRequest, NextResponse } from "next/server";
import { Groups, db, execute } from "../../../lib/db.ts";
import { requireSession } from "../../../lib/auth.ts";
import { audit, clientIp } from "../../../lib/audit.ts";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  return NextResponse.json({ groups: Groups.listGroups(db()) });
}

export async function POST(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const body = (await req.json()) as { chatId?: string; title?: string; persona?: string };
  const chatId = body.chatId?.trim();
  if (!chatId) return NextResponse.json({ error: "chatId required" }, { status: 400 });
  try {
    const group = Groups.addGroup(
      db(),
      chatId,
      body.title?.trim() || null,
      body.persona?.trim() || null,
    );
    audit("group_add", { chatId, title: group.title }, clientIp(req));
    return NextResponse.json({ group });
  } catch {
    return NextResponse.json({ error: `already watching ${chatId}` }, { status: 409 });
  }
}

export async function PATCH(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const body = (await req.json()) as { chatId: string; active?: boolean; persona?: string | null };
  if (body.active !== undefined) Groups.setGroupActive(db(), body.chatId, body.active);
  if (body.persona !== undefined) {
    execute(
      db(),
      "UPDATE watched_groups SET persona = ? WHERE chat_id = ?",
      body.persona,
      body.chatId,
    );
  }
  audit(
    "group_update",
    { chatId: body.chatId, active: body.active, persona: body.persona ?? undefined },
    clientIp(req),
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const chatId = req.nextUrl.searchParams.get("chatId");
  if (!chatId) return NextResponse.json({ error: "chatId required" }, { status: 400 });
  const removed = Groups.removeGroup(db(), chatId);
  if (removed) audit("group_remove", { chatId }, clientIp(req));
  return NextResponse.json({ removed });
}
