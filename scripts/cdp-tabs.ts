/** Check each tab's layout at every width — same suite of measurements as
 *  cdp-check.ts, but clicking through Watched groups / Products / Machine
 *  limits and the Telegram-groups modal. */
// Makes this file a module so `bun check` doesn't treat it as a global script.
export {};

const PORT = 9222,
  BASE = "http://127.0.0.1:3025",
  PW = "Luffa07";
const targets = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()) as Array<{
  type: string;
  webSocketDebuggerUrl: string;
}>;
const page = targets.find((t) => t.type === "page");
if (!page) throw new Error("no page target; start chrome with --remote-debugging-port");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 1;
const pending = new Map<number, (v: any) => void>();
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(String(ev.data));
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)!(m.result);
    pending.delete(m.id);
  }
});
const send = (m: string, p: Record<string, unknown> = {}) =>
  new Promise<any>((res) => {
    const i = id++;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method: m, params: p }));
  });
const ev = (e: string, awaitPromise = false) =>
  send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise }).then(
    (r) => r.result?.value,
  );
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: 1280,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});
await send("Page.navigate", { url: `${BASE}/login` });
await new Promise((r) => setTimeout(r, 1500));
await ev(
  `fetch("/api/login", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({password: ${JSON.stringify(PW)}}) }).then(r => r.ok)`,
  true,
);

const MEASURE = `
(() => {
  const vw = document.documentElement.clientWidth, doc = document.documentElement;
  const bad = [];
  for (const el of document.querySelectorAll(".flex-fill *, .modal-list *")) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.right > vw + 1)) { const k = el.tagName + "." + String(el.className).split(" ")[0];
      if (!bad.some(b => b.k === k)) bad.push({ k, right: Math.round(r.right), t: (el.textContent||"").trim().slice(0, 40) }); }
  }
  return JSON.stringify({
    path: location.pathname,
    vw, docScrollW: doc.scrollWidth, docOverflow: doc.scrollWidth > vw,
    paneOverflow: !![...document.querySelectorAll(".cols > .flex-fill")].find(el => el.scrollWidth > el.clientWidth + 1),
    bad: bad.slice(0, 6),
  });
})()`;

const TABS: Array<[string, string]> = [
  ["rate", "Rate & timing"],
  ["groups", "Watched groups"],
  ["products", "Products"],
  ["research-data", "Research notes"],
  ["limits", "Machine limits"],
];
for (const w of [320, 375, 768, 1024, 1440]) {
  await send("Emulation.setDeviceMetricsOverride", {
    width: w,
    height: 900,
    deviceScaleFactor: 1,
    mobile: w <= 600,
  });
  await send("Page.navigate", { url: BASE });
  await new Promise((r) => setTimeout(r, 2200));
  for (const [tid, label] of TABS) {
    // open nav drawer first on touch sizes (desktop shows it inline)
    await ev(
      `[...document.querySelectorAll(".float-nav.visible")].length && !document.querySelector(".nav-pane.open") ? [...document.querySelectorAll(".float-nav")][0]?.click() : null`,
    );
    await ev(
      `[...document.querySelectorAll(".nav button, .overlay-pane button")].find((b: Element) => (b as HTMLElement).textContent?.trim().startsWith(${JSON.stringify(label)}))?.click()`,
    );
    await new Promise((r) => setTimeout(r, 900));
    const r = JSON.parse(await ev(MEASURE));
    console.log(
      `w=${w} tab=${label.padEnd(14)} docOverflow=${r.docOverflow} paneOverflow=${r.paneOverflow} bad=${r.bad.length}${r.bad.length ? " :: " + r.bad.map((b: { k: string; right: number }) => b.k + "(" + b.right + ")").join(", ") : ""}`,
    );
  }
  // modal (only reachable from groups tab)
  await ev(
    `[...document.querySelectorAll(".nav button, .overlay-pane button")].find((b: Element) => (b as HTMLElement).textContent?.trim().startsWith("Watched groups"))?.click()`,
  );
  await new Promise((r) => setTimeout(r, 600));
  await ev(
    `[...document.querySelectorAll("button")].find((b: Element) => (b as HTMLElement).textContent?.includes("List all Telegram groups"))?.click()`,
  );
  await new Promise((r) => setTimeout(r, 3000));
  const modal = JSON.parse(
    await ev(`(() => { const m = document.querySelector(".modal.open .modal-card");
    if (!m) return JSON.stringify({open:false}); const r = m.getBoundingClientRect();
    return JSON.stringify({ open: true, w: Math.round(r.width), right: Math.round(r.right), h: Math.round(r.height),
      listOverflow: !![...m.querySelectorAll(".modal-list")].find(el => el.scrollWidth > el.clientWidth + 1) }); })()`),
  );
  console.log(
    `w=${w} modal           open=${modal.open} w=${modal.w} right=${modal.right} listOverflow=${modal.listOverflow ?? "-"}`,
  );
  await ev(
    `[...document.querySelectorAll(".modal button")].find(b => b.textContent.trim() === "Close")?.click()`,
  );
}
ws.close();
