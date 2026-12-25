import { NextRequest, NextResponse } from "next/server";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { requireSession } from "../../../lib/auth.ts";
import { audit, clientIp } from "../../../lib/audit.ts";

export const dynamic = "force-dynamic";

/** The bot panel lives one directory up from this package — same convention as lib/configfile.ts. */
const ROOT = resolve(process.cwd(), "..");
const PID_FILE = join(ROOT, ".bot.pid");

function readPidFile(): number | null {
  try {
    if (!existsSync(PID_FILE)) return null;
    const text = readFileSync(PID_FILE, "utf8").trim();
    if (!text) return null;
    const pid = Number(text);
    return Number.isFinite(pid) ? pid : null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const pid = readPidFile();
  if (pid === null) {
    return NextResponse.json(
      { error: "bot pid file not found — start the bot first" },
      { status: 404 },
    );
  }

  // Tell the running bot process to shut down (SIGTERM, handled gracefully in src/index.ts).
  try {
    process.kill(pid);
  } catch {
    // process may already be gone — that's fine, we still spawn a fresh one.
  }

  // Give the old process a moment to exit and clear its pid file.
  await new Promise((resolve) => setTimeout(resolve, 1500));

  // Clear any stale pid file left behind.
  try {
    if (existsSync(PID_FILE)) unlinkSync(PID_FILE);
  } catch {}

  // Rerun the single-command entry point without opening the browser (we're already
  // inside the browser), detached so it outlives this panel request.
  spawn("bun", ["2e3grams", "--no-browser"], {
    cwd: ROOT,
    stdio: ["ignore", "inherit", "inherit"],
    detached: true,
    env: { ...process.env },
  }).unref();

  audit("restart", { oldPid: pid }, clientIp(req));

  return NextResponse.json({ ok: true, restarted: pid });
}
