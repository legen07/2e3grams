#!/usr/bin/env bun
/**
 * `bun run start:all` — fully start 2e3grams from the repo root.
 *
 * Starts the Telegram bot service and the Next.js control panel together,
 * then opens the webapp in your default browser (unless `--no-browser` is
 * passed). Press Ctrl+C to stop everything.
 *
 * Usage:
 *   bun run start:all           # start bot + panel, open browser
 *   bun run start:all --no-browser  # start both, skip opening the browser
 */

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import * as path from "node:path";
import { readConfigSection } from "../src/configfile.ts";
import { CHATJIMMY_PROXY_PORT, migrateLegacyDotEnv } from "../src/config.ts";

const ROOT = path.resolve(import.meta.dir, "..");
const WEB = path.join(ROOT, "web");
const WEB_URL = "http://localhost:3000";
migrateLegacyDotEnv(ROOT);
// The proxy port: the environment wins, then the proxy section of cordis.yml,
// then the compiled default.
const proxyPort = readConfigSection("proxy", ROOT).port;
const fallbackPort =
  typeof proxyPort === "number"
    ? proxyPort
    : Number.parseInt(typeof proxyPort === "string" ? proxyPort : "", 10);
const PROXY_PORT = Number.parseInt(
  process.env.PORT ?? String(Number.isFinite(fallbackPort) ? fallbackPort : CHATJIMMY_PROXY_PORT),
  10,
);
/** Written by src/index.ts, read by the panel's Restart button — same pid file here. */
const PID_FILE = path.join(ROOT, ".bot.pid");

const noBrowser = process.argv.includes("--no-browser");

let bot: ReturnType<typeof spawn> | null = null;
let web: ReturnType<typeof spawn> | null = null;
let proxy: ReturnType<typeof spawn> | null = null;
let shuttingDown = false;

function log(...args: unknown[]) {
  console.log("[start:all]", ...args);
}

function spawnBun(script: string[], cwd: string, label: string) {
  const child = spawn("bun", script, {
    cwd,
    stdio: ["ignore", "inherit", "inherit"],
    env: { ...process.env },
  });
  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    log(`${label} exited (code ${code}, signal ${signal})`);
  });
  child.on("error", (err) => {
    log(`${label} failed to start:`, err.message);
  });
  return child;
}

async function runBun(script: string[], cwd: string, label: string): Promise<void> {
  log(`${label}: running bun ${script.join(" ")}`);
  const child = spawn("bun", script, {
    cwd,
    stdio: ["ignore", "inherit", "inherit"],
    env: { ...process.env },
  });
  await new Promise<void>((resolve, reject) => {
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${label} exited with code ${code}`));
    });
    child.on("error", reject);
  });
}

async function portReady(port: number, timeoutMs = 120_000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://localhost:${port}/`);
      if (res.status < 500) return true;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

/** One-shot probe of the bundled chatjimmy proxy's health endpoint. */
async function proxyHealthy(): Promise<boolean> {
  try {
    const res = await fetch(`http://127.0.0.1:${PROXY_PORT}/healthz`);
    return res.ok;
  } catch {
    return false;
  }
}

/** Probes the bundled chatjimmy proxy's health endpoint until it answers. */
async function proxyReady(timeoutMs = 10_000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await proxyHealthy()) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

/** State of the port the control panel wants: free, already ours, or squatted on. */
type WebPortState = "free" | "panel" | "foreign";

/**
 * Probes :3000 before anything is started. The panel's proxy bounces every
 * unauthenticated path to /login with a 307, so that redirect (and only it)
 * identifies a running instance of THIS panel.
 */
export async function probeWebPort(url = WEB_URL): Promise<WebPortState> {
  try {
    const res = await fetch(`${url}/`, { redirect: "manual" });
    if (res.status === 307 && (res.headers.get("location") ?? "").startsWith("/login")) {
      return "panel";
    }
    return "foreign";
  } catch {
    return "free";
  }
}

/** Reads the bot's pid file (written by src/index.ts) — null when absent or invalid. */
export function readBotPid(): number | null {
  try {
    const text = readFileSync(PID_FILE, "utf8").trim();
    if (!text) return null;
    const pid = Number(text);
    return Number.isFinite(pid) ? pid : null;
  } catch {
    return null;
  }
}

/** True when a process with this pid is alive — signal 0 never delivers anything. */
export function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function openBrowser(url: string): Promise<void> {
  const platform = process.platform;
  let cmd: string[];
  if (platform === "darwin") cmd = ["open", url];
  else if (platform === "win32") cmd = ["cmd", "/c", "start", "", url];
  else cmd = ["xdg-open", url];

  try {
    const { spawn } = await import("node:child_process");
    const opener = spawn(cmd[0]!, cmd.slice(1), {
      stdio: "ignore",
      detached: true,
    } as Parameters<typeof spawn>[2]);
    (opener as { unref(): void }).unref();
    log(`opened ${url}`);
  } catch (err) {
    log(`could not open browser automatically:`, (err as Error).message);
    log(`open the webapp yourself: ${url}`);
  }
}

async function shutdown(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  log("shutting down...");
  for (const child of [proxy, bot, web]) {
    if (!child) continue;
    try {
      child.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          try {
            child.kill("SIGKILL");
          } catch {}
          resolve();
        }, 5000);
        child.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    } catch {
      try {
        child.kill("SIGKILL");
      } catch {}
    }
  }
  log("stopped — bye");
  // exitCode, not a hardcoded 0: a main() failure (port squatted, build failed,
  // ...) sets it to 1 before calling us so the shell sees a real failure.
  process.exit(process.exitCode);
}

export async function main(): Promise<void> {
  // Preflight: nothing below makes sense twice. `start:all` is meant to be
  // idempotent — re-running it by hand (or through the panel's Restart button,
  // which reruns this script while the panel itself is still up) must reuse the
  // pieces already running instead of dying on EADDRINUSE and leaving orphans.
  const webPort = await probeWebPort();
  if (webPort === "foreign") {
    throw new Error(
      "port 3000 is already taken by something that is not the 2e3grams panel — " +
        "stop it and run `bun run start:all` again (the panel serves HTTP on :3000)",
    );
  }

  // Start the bundled chatjimmy proxy first so the fast model has an endpoint
  // before the bot makes its first research call. Non-fatal: if it cannot bind,
  // the bot still runs and degrades to un-grounded replies (pipeline catches).
  if (await proxyHealthy()) {
    log(`chatjimmy proxy already running on :${PROXY_PORT} — reusing it`);
  } else {
    proxy = spawnBun(["scripts/proxy.ts"], ROOT, "chatjimmy proxy");
    log(`chatjimmy proxy starting (scripts/proxy.ts on :${PROXY_PORT})`);
    proxy.once("exit", (code) => {
      if (!shuttingDown && code !== 0) {
        log(`warning: chatjimmy proxy exited (code ${code}) — fast model unavailable`);
        log("restart it on its own with: bun run proxy");
      }
    });
  }

  // Start the Telegram bot service — unless one already owns .bot.pid. The
  // panel's Restart button SIGTERMs the old bot and clears the pid file first,
  // so a fresh bot still spawns on restart.
  const botPid = readBotPid();
  if (botPid !== null && pidAlive(botPid)) {
    log(`bot already running (pid ${botPid}) — reusing it`);
  } else {
    bot = spawnBun(["src/index.ts"], ROOT, "bot");
    log("bot service starting (src/index.ts)");
  }

  // Build the Next.js control panel for production and serve it with
  // `next start` (production server) — not `next dev` (hot reload dev mode).
  // A panel already answering on :3000 is reused as-is: a rebuild would never
  // reach the running server, and a second `next start` would just die with
  // EADDRINUSE — so that case becomes an explicit "already running" log line.
  if (webPort === "panel") {
    log("web panel already running on :3000 — reusing it");
    log(
      "stop it (Ctrl+C its start:all, or `pkill -f 'next start'`) and re-run to serve a fresh build",
    );
  } else {
    await runBun(["run", "web:build"], ROOT, "web build");
    web = spawnBun(["run", "web:start"], ROOT, "web panel");
    log("web panel serving (web:start on :3000)");
  }

  // Handle signals so all children die with us.
  const once = (signal: NodeJS.Signals) => {
    process.once(signal, () => {
      log(`received ${signal}`);
      void shutdown();
    });
  };
  once("SIGINT");
  once("SIGTERM");

  // Wait for the panel to be reachable, then open the browser.
  const ready = await portReady(3000);
  if (!ready) {
    log("web panel did not become reachable in time; skipping browser");
  } else if (!noBrowser) {
    await openBrowser(WEB_URL);
  } else {
    log("browser disabled via --no-browser");
  }

  // Report whether the fast model's endpoint answered.
  if (await proxyReady()) {
    log(`chatjimmy proxy ready — fast model on http://127.0.0.1:${PROXY_PORT}/v1`);
  } else {
    log("chatjimmy proxy did not answer in time — the fast model will fail until it runs");
  }

  log("2e3grams running — press Ctrl+C to stop");
  log(`webapp: ${WEB_URL}`);

  // Keep the process alive until a child exits or we're signalled. When every
  // component was already running there is nothing left to supervise — and
  // nothing we may shut down — so report that and leave.
  if (!bot && !web && !proxy) {
    log("2e3grams already running — nothing to start");
    process.exit(0);
  }

  await new Promise<void>((resolve) => {
    const onExit = () => resolve();
    bot?.once("exit", onExit);
    web?.once("exit", onExit);
    proxy?.once("exit", onExit);
  });
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err);
    // shutdown() tears the children down; exitCode makes sure the process does
    // not look successful afterwards.
    process.exitCode = 1;
    void shutdown().catch(() => process.exit(1));
  });
}
