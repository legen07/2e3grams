import { NextRequest, NextResponse } from "next/server";
import { Products, db } from "../../../lib/db.ts";
import { requireSession } from "../../../lib/auth.ts";
import { audit, clientIp } from "../../../lib/audit.ts";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  return NextResponse.json({ products: Products.listProducts(db()) });
}

export async function POST(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const body = (await req.json()) as {
    name?: string;
    blurb?: string;
    link?: string | null;
    tags?: string[];
  };
  const name = body.name?.trim();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
  if (!body.blurb?.trim()) return NextResponse.json({ error: "blurb required" }, { status: 400 });
  try {
    const product = Products.addProduct(db(), {
      name,
      blurb: body.blurb.trim(),
      link: body.link?.trim() || null,
      tags: (body.tags ?? []).map((t) => t.trim()).filter(Boolean),
    });
    audit("product_add", { name }, clientIp(req));
    return NextResponse.json({ product });
  } catch {
    return NextResponse.json({ error: `product “${name}” already exists` }, { status: 409 });
  }
}

export async function PATCH(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const body = (await req.json()) as { name: string; active?: boolean };
  if (body.active !== undefined) Products.setProductActive(db(), body.name, body.active);
  audit("product_update", { name: body.name, active: body.active }, clientIp(req));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const name = req.nextUrl.searchParams.get("name");
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
  const removed = Products.removeProduct(db(), name);
  if (removed) audit("product_remove", { name }, clientIp(req));
  return NextResponse.json({ removed });
}
