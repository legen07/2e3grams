import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { appConfigSchema } from "../../../../src/config.ts";
import { KNOBS, SENSITIVE_KEYS, type CategoryId } from "../../../lib/settings.ts";
import { readEnvFile, writeEnvFile, repoRoot } from "../../../lib/envfile.ts";
import { requireSession } from "../../../lib/auth.ts";
import { audit, clientIp } from "../../../lib/audit.ts";

export const dynamic = "force-dynamic";

export interface KnobView {
  key: string;
  label: string;
  kind: string;
  unit?: string;
  description: string;
  value: string;
  default: string;
  sensitive: boolean;
  note?: string;
  enumValues?: string[];
  min?: number;
  max?: number;
  step?: number;
}

export interface CategoryView {
  id: CategoryId;
  label: string;
  group: string;
  knobs: KnobView[];
}

function mask(value: string): string {
  if (!value) return "";
  return "•".repeat(Math.min(8, value.length));
}

export async function GET(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const env = readEnvFile();
  const categories: CategoryView[] = [];
  for (const [id, label, group] of [
    ["connection", "Connection", "Telegram"],
    ["intelligence", "Intelligence", "Brain"],
    ["identity", "Reply identity", "Voice"],
    ["rate", "Rate & timing", "Behaviour"],
    ["pause", "Listener pause", "Behaviour"],
    ["research", "Web research", "Behaviour"],
    ["system", "System", "Machine"],
  ] as const) {
    categories.push({
      id,
      label,
      group,
      knobs: KNOBS.filter((k) => k.category === id).map((k) => {
        const raw = env[k.key] ?? "";
        return {
          key: k.key,
          label: k.label,
          kind: k.kind,
          unit: k.unit,
          description: k.description,
          value: SENSITIVE_KEYS.has(k.key) ? mask(raw) : raw,
          default: k.default,
          sensitive: SENSITIVE_KEYS.has(k.key),
          note: k.note,
          enumValues: k.enumValues,
          min: k.min,
          max: k.max,
          step: k.step,
        };
      }),
    });
  }
  const { version } = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")) as {
    version: string;
  };
  return NextResponse.json({ categories, version });
}

/** Validates updates against the shared Zod schema, then rewrites .env. */
export async function PUT(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const body = (await req.json()) as { updates?: Record<string, string> };
  const updates = body.updates ?? {};
  const known = new Set(KNOBS.map((k) => k.key));
  const unknown = Object.keys(updates).filter((k) => !known.has(k));
  if (unknown.length > 0) {
    return NextResponse.json({ error: `unknown key(s): ${unknown.join(", ")}` }, { status: 400 });
  }

  // Sensitive fields arrive masked from the UI; an empty edit means "unchanged".
  const file = readEnvFile();
  const effective: Record<string, string> = { ...file };
  for (const [key, value] of Object.entries(updates)) {
    if (SENSITIVE_KEYS.has(key) && (value === "" || value.startsWith("•"))) continue;
    effective[key] = value;
  }

  // Nothing to change?
  const changed = Object.keys(updates).filter((k) => effective[k] !== file[k]);

  const parsed = appConfigSchema.safeParse(effective);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") },
      { status: 400 },
    );
  }

  const toWrite: Record<string, string> = {};
  for (const key of changed) toWrite[key] = effective[key]!;
  if (Object.keys(toWrite).length > 0) {
    writeEnvFile(toWrite);
    audit("settings_write", { keys: Object.keys(toWrite) }, clientIp(req));
  }

  return NextResponse.json({
    ok: true,
    written: toWrite,
    restartRequired: Object.keys(toWrite).length > 0,
  });
}
