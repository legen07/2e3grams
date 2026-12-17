"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Masthead } from "../components/Masthead.tsx";
import { SideNav, type TabId } from "../components/SideNav.tsx";
import { KnobTable } from "../components/KnobTable.tsx";
import { Wires } from "../components/Wires.tsx";
import { Ticker } from "../components/Ticker.tsx";
import { Banner } from "../components/Banner.tsx";
import { GroupsTab } from "../components/GroupsTab.tsx";
import { ProductsTab } from "../components/ProductsTab.tsx";
import { ResearchDataTab } from "../components/ResearchDataTab.tsx";
import { LimitsTab } from "../components/LimitsTab.tsx";
import { TelegramGroupsModal } from "../components/TelegramGroupsModal.tsx";
import {
  api,
  type CategoryView,
  type LogsPayload,
  type Product,
  type ResearchStat,
  type WatchedGroup,
} from "../lib/client.ts";

const POLL_MS = 4000;

/** Detects tablet-or-smaller screens so the shell can collapse panes into drawers. */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const handler = (e: MediaQueryListEvent) => setMatches(e.matches);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, [query]);
  return matches;
}

export default function Page() {
  const [version, setVersion] = useState("…");
  const [categories, setCategories] = useState<CategoryView[] | null>(null);
  const [logs, setLogs] = useState<LogsPayload | null>(null);
  const [groups, setGroups] = useState<WatchedGroup[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [research, setResearch] = useState<ResearchStat[]>([]);
  const [tab, setTab] = useState<TabId>("rate");
  const [restartError, setRestartError] = useState<string | null>(null);
  const [restartKeys, setRestartKeys] = useState<string[]>([]);
  const [restarting, setRestarting] = useState(false);
  const [telegramGroupsOpen, setTelegramGroupsOpen] = useState(false);

  /* drawer state */
  const [navOpen, setNavOpen] = useState(false);
  const [wiresOpen, setWiresOpen] = useState(false);
  const isTabletOrLess = useMediaQuery("(max-width: 900px)");
  const isMobile = useMediaQuery("(max-width: 600px)");

  /* on desktop the panes are always visible in the grid; on <=tablet they live in drawers */
  const loadSettings = useCallback(async () => {
    const data = await api<{ categories: CategoryView[]; version: string }>("/api/settings");
    setCategories(data.categories);
    setVersion(data.version);
  }, []);

  const handleRestart = useCallback(async () => {
    setRestarting(true);
    setRestartError(null);
    try {
      await api<{ ok: boolean; restarted: number }>("/api/restart", {
        method: "POST",
      });
      await new Promise((r) => setTimeout(r, 2000));
      await loadSettings();
    } catch (err) {
      setRestartError(
        err instanceof Error ? err.message : "Restart failed — check the logs.",
      );
    } finally {
      setRestarting(false);
    }
  }, [loadSettings]);

  const loadLogs = useCallback(async () => {
    try {
      setLogs(await api<LogsPayload>("/api/logs"));
    } catch {
      // keep the last known view — a single failed poll is not worth a UI error
    }
  }, []);

  const loadRuntime = useCallback(async () => {
    const [g, p, r] = await Promise.all([
      api<{ groups: WatchedGroup[] }>("/api/groups"),
      api<{ products: Product[] }>("/api/products"),
      api<{ stats: ResearchStat[] }>("/api/research"),
    ]);
    setGroups(g.groups);
    setProducts(p.products);
    setResearch(r.stats);
  }, []);

  useEffect(() => {
    void loadSettings();
    void loadLogs();
    void loadRuntime();
    const id = setInterval(() => void loadLogs(), POLL_MS);
    return () => clearInterval(id);
  }, [loadSettings, loadLogs, loadRuntime]);

  const dbPath = useMemo(() => {
    const sys = categories?.find((c) => c.id === "system");
    return sys?.knobs.find((k) => k.key === "DB_PATH")?.value ?? "data/2e3grams.sqlite";
  }, [categories]);

  const activeCategory = categories?.find((c) => c.id === tab) ?? null;
  const stats = logs?.stats;

  return (
    <div className="sheet">
      <header className="mast">
        <Masthead
          version={version}
          groups={stats?.groups ?? 0}
          actionsToday={stats?.actionsToday ?? 0}
          researchNotes={stats?.researchNotes ?? 0}
          lastEvent={stats?.lastEvent ?? null}
          logEnabled={logs?.log.enabled ?? false}
        />
      </header>

      <main className="mid">
        <div className="cols">
          {/* left pane — navigation */}
          <nav className="nav">
            {categories && (
              <>
                {[
                  { title: "Telegram", group: "Telegram" },
                  { title: "Brain", group: "Brain" },
                  { title: "Voice", group: "Voice" },
                  { title: "Behaviour", group: "Behaviour" },
                  { title: "Machine", group: "Machine" },
                ].map((s) => {
                  const rows = categories
                    .filter((c) => c.group === s.group)
                    .map((c) => ({ id: c.id as TabId, label: c.label, count: c.knobs.length }));
                  return (
                    <div key={s.title}>
                      <h4>{s.title}</h4>
                      {rows.map((r) => (
                        <button
                          key={r.id}
                          className={tab === r.id ? "on" : ""}
                          onClick={() => {
                            setTab(r.id);
                            if (isTabletOrLess) setNavOpen(false);
                          }}
                          aria-current={tab === r.id}
                        >
                          {r.label}
                          {r.count !== undefined && <span className="n">{r.count}</span>}
                        </button>
                      ))}
                    </div>
                  );
                })}
                <div>
                  <h4>Runtime — sqlite, live</h4>
                  <button
                    key="groups"
                    className={tab === "groups" ? "on" : ""}
                    onClick={() => {
                      setTab("groups");
                      if (isTabletOrLess) setNavOpen(false);
                    }}
                    aria-current={tab === "groups"}
                  >
                    Watched groups
                    <span className="n">{groups.filter((g) => g.active).length}</span>
                  </button>
                  <button
                    key="products"
                    className={tab === "products" ? "on" : ""}
                    onClick={() => {
                      setTab("products");
                      if (isTabletOrLess) setNavOpen(false);
                    }}
                    aria-current={tab === "products"}
                  >
                    Products
                    <span className="n">{products.filter((p) => p.active).length}</span>
                  </button>
                  <button
                    key="research-data"
                    className={tab === "research-data" ? "on" : ""}
                    onClick={() => {
                      setTab("research-data");
                      if (isTabletOrLess) setNavOpen(false);
                    }}
                    aria-current={tab === "research-data"}
                  >
                    Research notes
                  </button>
                </div>
                <h4>Read-only</h4>
                <button
                  className={tab === "limits" ? "on" : ""}
                  onClick={() => {
                    setTab("limits");
                    if (isTabletOrLess) setNavOpen(false);
                  }}
                >
                  Machine limits
                </button>
                <div className="note">
                  Env knobs are written straight to <b>.env</b> — validated by the same Zod schema
                  the bot boots with, so a bad value dies here, not at startup. Runtime rows hit
                  SQLite and take effect on the next message, no restart.
                </div>
                <button
                  className="restart-btn"
                  disabled={restarting}
                  onClick={handleRestart}
                  title="Restart the bot"
                >
                  ↻ Restart bot
                </button>
                {restartError && (
                  <div className="err-row">
                    <span className="msg">✖ {restartError}</span>
                    <button
                      type="button"
                      className="mini"
                      onClick={() => void handleRestart()}
                      disabled={restarting}
                    >
                      Retry
                    </button>
                  </div>
                )}
              </>
            )}
          </nav>

          {/* center pane — scrollable content */}
          <div className="flex-fill">
            <Banner keys={restartKeys} onDismiss={() => setRestartKeys([])} />
            {!categories && <p className="sec-d">Loading settings…</p>}
            {activeCategory && (
              <KnobTable
                key={activeCategory.id}
                category={activeCategory}
                onSaved={loadSettings}
                onRestart={(key) => setRestartKeys((ks) => (ks.includes(key) ? ks : [...ks, key]))}
              />
            )}
            {tab === "limits" && <LimitsTab />}
            {tab === "groups" && (
              <div style={{ position: "relative" }}>
                <GroupsTab groups={groups} onChanged={loadRuntime} />
                <button
                  className="btn small ghost"
                  style={{ marginTop: 10, float: "right" }}
                  onClick={() => setTelegramGroupsOpen(true)}
                >
                  List all Telegram groups
                </button>
              </div>
            )}
            {tab === "products" && <ProductsTab products={products} onChanged={loadRuntime} />}
            {tab === "research-data" && (
              <ResearchDataTab stats={research} onChanged={loadRuntime} />
            )}
          </div>

          {/* right pane — wires (log rail), inline on desktop */}
          <Wires
            className="wires inline"
            lines={logs?.log.lines ?? []}
            actions={logs?.actions ?? []}
            enabled={logs?.log.enabled ?? false}
            path={logs?.log.path ?? null}
          />
        </div>
      </main>

      <div className="status-bar">
        <b>GUARDRAIL</b> {stats?.actionsToday ?? 0} counted actions today &nbsp;·&nbsp;
        <b>GROUPS</b> {stats?.groups ?? 0} watched &nbsp;·&nbsp;
        <b>RESEARCH</b> {stats?.researchNotes ?? 0} notes cached &nbsp;·&nbsp;
        <b>LOG_FILE</b> {logs?.log.path ?? "off"} &nbsp;·&nbsp;
        <b>DB</b> {dbPath} &nbsp;·&nbsp;
        <span>Panels read live; env edits apply on next bot start</span>
      </div>

      {/* collapsible nav drawer (left) */}
      <div
        className={`overlay-backdrop ${navOpen ? "open" : ""}`}
        onClick={() => setNavOpen(false)}
      />
      <aside className={`overlay-pane nav-pane ${navOpen ? "open" : ""}`}>
        <header>
          <h2>Controls</h2>
          <button className="close" onClick={() => setNavOpen(false)}>
            Close
          </button>
        </header>
        <div className="pane-body">
          <SideNav
            categories={categories ?? []}
            groups={groups.filter((g) => g.active).length}
            products={products.filter((p) => p.active).length}
            active={tab}
            onSelect={(t) => {
              setTab(t);
              if (isTabletOrLess) setNavOpen(false);
            }}
            onRestart={handleRestart}
            restarting={restarting}
          />
        </div>
      </aside>

      {/* collapsible wires drawer (right) */}
      <div
        className={`overlay-backdrop ${wiresOpen ? "open" : ""}`}
        onClick={() => setWiresOpen(false)}
      />
      <aside className={`overlay-pane wires-pane ${wiresOpen ? "open" : ""}`}>
        <header>
          <h2>The wires</h2>
          <button className="close" onClick={() => setWiresOpen(false)}>
            Close
          </button>
        </header>
        <div className="pane-body">
          <Wires
            lines={logs?.log.lines ?? []}
            actions={logs?.actions ?? []}
            enabled={logs?.log.enabled ?? false}
            path={logs?.log.path ?? null}
          />
        </div>
      </aside>

      {/* floating nav button (left) — visible on tablet-or-less */}
      {isTabletOrLess && (
        <button
          className="float-btn float-nav visible"
          onClick={() => setNavOpen(true)}
          aria-label="Open navigation"
        >
          ≡
        </button>
      )}

      {/* floating logs button (right) — visible on <=tablet */}
      {isTabletOrLess && (
        <button
          className="float-btn float-wires visible"
          onClick={() => setWiresOpen(true)}
          aria-label="Open logs"
        >
          logs
        </button>
      )}

      <TelegramGroupsModal open={telegramGroupsOpen} onClose={() => setTelegramGroupsOpen(false)} />
    </div>
  );
}
