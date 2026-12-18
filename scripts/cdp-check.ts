/**
 * CDP-driven layout check for the 2e3grams control panel (audit #13/#57).
 *
 * Connects to a headless Chrome over the DevTools protocol, loads the panel
 * at each target viewport, and measures real layout regressions:
 *   - horizontal overflow (scrollWidth > clientWidth at the <html> level and
 *     inside the scrollable panes)
 *   - the specific elements poking past the viewport
 *   - clipped/fixed elements and text overlap
 *
 * Usage: bun scripts/cdp-check.ts <chromeWsOrPort> <url> <outDir>
 */

/** Makes this file a module so its top-level declarations don't collide
 *  with other scripts under `bun check`. */
export {};

const [, , endpoint, baseUrl, outDir] = process.argv;
if (!endpoint || !baseUrl || !outDir) {
  console.error("usage: cdp-check.ts <debugPort> <baseUrl> <outDir>");
  process.exit(2);
}

const PORT = Number(endpoint);
const PASSWORD = process.argv[5] ?? "";

interface CdpCommand {
  id: number;
  method: string;
  params?: Record<string, unknown>;
}

type CdpHandler = (msg: any) => void;

/** Minimal CDP client on a raw WebSocket (Bun has one built in). */
class Cdp {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: unknown) => void }>();
  private listeners: CdpHandler[] = [];

  constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(typeof ev.data === "string" ? ev.data : "");
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
      } else {
        for (const l of this.listeners) l(msg);
      }
    });
  }

  static async connect(url: string): Promise<Cdp> {
    const ws = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener("open", () => resolve(), { once: true });
      ws.addEventListener("error", () => reject(new Error("ws error")), { once: true });
    });
    return new Cdp(ws);
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<any> {
    const id = this.nextId++;
    const cmd: CdpCommand = { id, method, params };
    this.ws.send(JSON.stringify(cmd));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  on(handler: CdpHandler): void {
    this.listeners.push(handler);
  }

  close(): void {
    this.ws.close();
  }
}

/** The measurement payload returned from the page. */
interface LayoutReport {
  viewport: number;
  url: string;
  htmlScrollWidth: number;
  clientWidth: number;
  overflowsHorizontally: boolean;
  overflowing: Array<{ tag: string; cls: string; right: number; text: string }>;
  panes: Array<{ name: string; scrollW: number; clientW: number; overflow: boolean }>;
  clippedFixed: string[];
  consoleErrors: string[];
  horizontalScrollbar: boolean;
}

const MEASURE = `
(() => {
  const vw = document.documentElement.clientWidth;
  const doc = document.documentElement;
  const report = {
    htmlScrollWidth: doc.scrollWidth,
    clientWidth: vw,
    overflowsHorizontally: doc.scrollWidth > vw,
    overflowing: [],
    panes: [],
    clippedFixed: [],
    horizontalScrollbar: window.innerWidth > document.documentElement.clientWidth,
  };

  // Every element whose right edge sits past the viewport width.
  const seen = new Set();
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1 || r.left < -1) {
      const key = el.tagName + "." + (el.className.baseVal !== undefined ? "" : el.className);
      if (seen.has(key)) continue;
      seen.add(key);
      report.overflowing.push({
        tag: el.tagName,
        cls: typeof el.className === "string" ? el.className : "",
        right: Math.round(r.right),
        text: (el.textContent || "").trim().slice(0, 60),
      });
    }
  }

  // The scrollable panes the app uses — check each for inner overflow.
  const paneSelectors = [".mid > .flex-fill", ".nav", ".wires.inline", ".modal-list", "table"];
  for (const sel of paneSelectors) {
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      report.panes.push({
        name: sel + (el.className ? "." + String(el.className).split(" ")[0] : ""),
        scrollW: Math.round(el.scrollWidth),
        clientW: Math.round(el.clientWidth),
        overflow: el.scrollWidth > el.clientWidth + 1,
      });
    }
  }

  // Fixed/sticky elements must not be clipped by the viewport.
  for (const el of document.querySelectorAll("*")) {
    const pos = getComputedStyle(el).position;
    if (pos === "fixed" || pos === "sticky") {
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 || r.width > vw) {
        report.clippedFixed.push(
          el.tagName + "." + String(el.className).slice(0, 30) + " w=" + Math.round(r.width),
        );
      }
    }
  }

  return report;
})()
`;

async function waitForLoad(cd: Cdp, timeoutMs = 15000): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    cd.on((msg) => {
      if (msg.method === "Page.loadEventFired") finish();
    });
    setTimeout(finish, timeoutMs);
  });
}

async function evaluate<T>(cd: Cdp, expr: string, awaitPromise = false): Promise<T> {
  const res = await cd.send("Runtime.evaluate", {
    expression: expr,
    returnByValue: true,
    awaitPromise,
  });
  if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails).slice(0, 300));
  return res.result.value as T;
}

async function login(cd: Cdp, url: string, password: string): Promise<boolean> {
  // POST from inside the login page (same origin) so the browser stores the
  // session cookies itself; then navigate to the panel and confirm we were
  // not bounced back to /login.
  if (!password) return false;
  await cd.send("Page.navigate", { url: `${url}/login` });
  await waitForLoad(cd);
  const ok = await evaluate<boolean>(
    cd,
    `
    (async () => {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ${JSON.stringify(password)} }),
      });
      return res.ok;
    })()
  `,
    true,
  );
  if (!ok) return false;
  await cd.send("Page.navigate", { url });
  await waitForLoad(cd);
  await new Promise((r) => setTimeout(r, 1500));
  return !(await evaluate<string>(cd, "window.location.pathname")).startsWith("/login");
}

async function snapshot(cd: Cdp, path: string): Promise<void> {
  const res = await cd.send("Page.captureScreenshot", { format: "png" });
  await Bun.write(path, Buffer.from(res.data, "base64"));
}

async function checkAt(
  cd: Cdp,
  url: string,
  width: number,
  height: number,
  mobile: boolean,
  outDir: string,
): Promise<LayoutReport> {
  await cd.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
  });
  await cd.send("Page.navigate", { url });
  await waitForLoad(cd);
  // Let React hydrate and the first API round-trips settle.
  await new Promise((r) => setTimeout(r, 2500));

  const report = await evaluate<LayoutReport>(cd, MEASURE);
  report.viewport = width;
  report.url = url;
  await snapshot(cd, `${outDir}/panel-${width}.png`);

  // Also capture the Telegram-groups modal at this width (the riskiest popup).
  // It is opened by the "List all Telegram groups" button on the groups tab.
  await evaluate(
    cd,
    `
    (() => {
      const navBtn = [...document.querySelectorAll("button")]
        .find((b) => b.textContent.trim().startsWith("Watched groups"));
      navBtn?.click();
    })()
  `,
  );
  await new Promise((r) => setTimeout(r, 400));
  await evaluate(
    cd,
    `
    (() => {
      const btn = [...document.querySelectorAll("button")]
        .find((b) => b.textContent.includes("List all Telegram groups"));
      btn?.click();
    })()
  `,
  );
  await new Promise((r) => setTimeout(r, 2500));
  const modalOpen = await evaluate<boolean>(
    cd,
    `!!document.querySelector(".modal.open .modal-card")`,
  );
  if (modalOpen) {
    await snapshot(cd, `${outDir}/panel-${width}-modal.png`);
    await evaluate(
      cd,
      `[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Close")?.click()`,
    );
  }

  return report;
}

async function main(): Promise<void> {
  const targets = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()) as Array<{
    type: string;
    webSocketDebuggerUrl: string;
  }>;
  const page = targets.find((t) => t.type === "page");
  if (!page) throw new Error("no page target; start chrome with --remote-debugging-port");
  const cd = await Cdp.connect(page.webSocketDebuggerUrl);

  await cd.send("Page.enable");
  await cd.send("Runtime.enable");

  const consoleErrors: string[] = [];
  cd.on((msg) => {
    if (msg.method === "Runtime.exceptionThrown") {
      consoleErrors.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 200));
    }
  });

  const ok = await login(cd, baseUrl!, PASSWORD);
  console.log("login:", ok ? "ok" : "SKIPPED/failed (continuing unauthenticated)");

  const sizes = [320, 375, 768, 1024, 1440];
  const tall = 900;
  const reports: LayoutReport[] = [];
  for (const w of sizes) {
    const mobile = w <= 600;
    const r = await checkAt(cd, baseUrl!, w, tall, mobile, outDir!);
    r.consoleErrors = consoleErrors.slice();
    reports.push(r);
    console.log(
      `w=${w} overflow=${r.overflowsHorizontally} scrollW=${r.htmlScrollWidth}/${r.clientWidth}` +
        ` panes=${r.panes.filter((p) => p.overflow).length} poking=${r.overflowing.length}` +
        ` clippedFixed=${r.clippedFixed.length}`,
    );
  }

  await Bun.write(`${outDir}/report.json`, JSON.stringify(reports, null, 2));
  cd.close();
}

await main();
