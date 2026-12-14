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

export default function Page() {
  const [version, setVersion] = useState("…");
  const [categories, setCategories] = useState<CategoryView[] | null>(null);
  const [logs, setLogs] = useState<LogsPayload | null>(null);
  const [groups, setGroups] = useState<WatchedGroup[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [research, setResearch] = useState<ResearchStat[]>([]);
  const [tab, setTab] = useState<TabId>("rate");
  const [restartKeys, setRestartKeys] = useState<string[]>([]);
  const [telegramGroupsOpen, setTelegramGroupsOpen] = useState(false);

  const loadSettings = useCallback(async () => {
    const data = await api<{ categories: CategoryView[]; version: string }>("/api/settings");
    setCategories(data.categories);
    setVersion(data.version);
  }, []);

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
      <Masthead
        version={version}
        groups={stats?.groups ?? 0}
        actionsToday={stats?.actionsToday ?? 0}
        researchNotes={stats?.researchNotes ?? 0}
        lastEvent={stats?.lastEvent ?? null}
        logEnabled={logs?.log.enabled ?? false}
      />

      <div className="cols">
        <SideNav
          categories={categories ?? []}
          groups={groups.filter((g) => g.active).length}
          products={products.filter((p) => p.active).length}
          active={tab}
          onSelect={setTab}
        />

        <main className="mid">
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
          {tab === "research-data" && <ResearchDataTab stats={research} onChanged={loadRuntime} />}
        </main>

        <Wires
          lines={logs?.log.lines ?? []}
          actions={logs?.actions ?? []}
          enabled={logs?.log.enabled ?? false}
          path={logs?.log.path ?? null}
        />
      </div>

      <TelegramGroupsModal open={telegramGroupsOpen} onClose={() => setTelegramGroupsOpen(false)} />

      <Ticker
        groups={stats?.groups ?? 0}
        actionsToday={stats?.actionsToday ?? 0}
        researchNotes={stats?.researchNotes ?? 0}
        logFile={logs?.log.path ?? null}
        dbPath={dbPath}
      />
    </div>
  );
}
