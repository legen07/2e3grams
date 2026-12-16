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
import * as path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");
const WEB = path.join(ROOT, "web");
const WEB_URL = "http://localhost:3000";

const noBrowser = process.argv.includes("--no-browser");

let bot: ReturnType<typeof spawn> | null = null;
let web: ReturnType<typeof spawn> | null = null;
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
  for (const child of [bot, web]) {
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
  process.exit(0);
}

export async function main(): Promise<void> {
  // Start the Telegram bot service.
  bot = spawnBun(["src/index.ts"], ROOT, "bot");
  log("bot service starting (src/index.ts)");

  // Build the Next.js control panel for production and serve it with
  // `next start` (production server) — not `next dev` (hot reload dev mode).
  await runBun(["run", "web:build"], ROOT, "web build");
  web = spawnBun(["run", "web:start"], ROOT, "web panel");
  log("web panel serving (web:start on :3000)");

  // Handle signals so both children die with us.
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

  log("2e3grams running — press Ctrl+C to stop");
  log(`webapp: ${WEB_URL}`);

  // Keep the process alive until a child exits or we're signalled.
  await new Promise<void>((resolve) => {
    const onExit = () => resolve();
    bot?.once("exit", onExit);
    web?.once("exit", onExit);
  });
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err);
    void shutdown().catch(() => process.exit(1));
  });
}
