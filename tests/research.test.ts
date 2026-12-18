import { test, expect } from "bun:test";
import type { SqlDb } from "../src/db/driver.ts";
import { openDb } from "../src/db/client.ts";
import {
  focusKey,
  forgetResearch,
  freshNotes,
  normalizeClaim,
  researchStats,
  saveNotes,
  type ResearchNote,
} from "../src/db/research.ts";
import { htmlToText, normalizeUrl, parseResults } from "../src/research/tools.ts";
import {
  budgetFrom,
  think,
  type ResearchBudget,
  type StepContext,
  type StepDecision,
} from "../src/research/loop.ts";
import type { AppConfig } from "../src/config.ts";

function freshDb(): SqlDb {
  return openDb(":memory:");
}

function aNote(question: string, answer = "verified", ts = Date.now()): ResearchNote {
  return { question, answer, sourceUrl: "https://example.com", sourceTitle: "Example", ts };
}

function defaultBudget(overrides: Partial<ResearchBudget> = {}): ResearchBudget {
  return {
    maxSteps: 3,
    maxQueries: 3,
    maxReads: 2,
    deadlineMs: Date.now() + 30_000,
    freshMs: 6 * 60 * 60 * 1000,
    ...overrides,
  };
}

const baseConfig = {
  AI_MODEL: "test-model",
  AI_BASE_URL: "https://example.com/v1",
  AI_API_KEY: "test-key",
  RESEARCH_MAX_STEPS: 3,
  RESEARCH_MAX_QUERIES: 3,
  RESEARCH_MAX_READS: 2,
  RESEARCH_TIMEOUT_MS: 30_000,
  RESEARCH_NOTE_FRESH_MS: 6 * 60 * 60 * 1000,
} as unknown as AppConfig;

test("normalizeUrl dedups, strips tracking and rejects junk", () => {
  expect(normalizeUrl("//example.com/a")).toBe("https://example.com/a");
  expect(normalizeUrl("example.com/a")).toBe(null); // no scheme — never followed blindly
  expect(normalizeUrl("https://example.com/a?utm_source=x&keep=1#frag")).toBe(
    "https://example.com/a?keep=1",
  );
  expect(normalizeUrl("javascript:alert(1)")).toBe(null);
  expect(normalizeUrl("  ")).toBe(null);
});

test("htmlToText strips noise and decodes entities", () => {
  const html = `<html><head><title>Page</title><style>p{color:red}</style></head>
  <body><script>evil()</script><p>FIRST &amp; second &lt;b&gt;</p><br/><div>line two&nbsp;here</div></body>`;
  expect(htmlToText(html)).toBe("FIRST & second <b>\n\nline two here");
});

test("parseResults reads DuckDuckGo HTML with redirect links", () => {
  const html = `<div class="result">
    <h2><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fespn.com%2Fmatch&amp;rut=x">Messi fit for El Clásico</a></h2>
    <a class="result__snippet" href="#">Messi is available after his card was rescinded</a>
  </div>
  <div class="result">
    <h2><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Freuters.com%2Fx">Neymar benched</a></h2>
    <a class="result__snippet" href="#">Coach confirms Neymar starts on the bench</a>
  </div>`;
  const results = parseResults(html);
  expect(results).toHaveLength(2);
  expect(results[0]?.title).toBe("Messi fit for El Clásico");
  expect(results[0]?.url).toBe("https://espn.com/match");
  expect(results[0]?.snippet).toContain("card was rescinded");
  expect(results[1]?.url).toBe("https://reuters.com/x");
});

test("research notes are saved per group and expire with the reuse window", () => {
  const db = freshDb();
  const key = focusKey(["Messi red card", "Neymar benched"]);
  saveNotes(db, "-100", key, [aNote("messi red card"), aNote("neymar benched")]);

  expect(freshNotes(db, "-100", key, 60_000)).toHaveLength(2);

  // A stale note is not reused.
  const stale = aNote("old question", "old answer", Date.now() - 7 * 60 * 60 * 1000);
  saveNotes(db, "-100", key, [stale]);
  expect(freshNotes(db, "-100", key, 6 * 60 * 60 * 1000)).toHaveLength(2);

  // A different group or a different claim set never sees these notes.
  expect(freshNotes(db, "-200", key, 60_000)).toHaveLength(0);
  expect(freshNotes(db, "-100", focusKey(["Ronaldo injury"]), 60_000)).toHaveLength(0);
  expect(forgetResearch(db, "-100")).toBe(3);
  expect(freshNotes(db, "-100", key, 60_000)).toHaveLength(0);
});

test("focusKey is stable for the same claims in any order or casing", () => {
  expect(focusKey(["Messi red card?!"])).toBe(focusKey(["messi red card"]));
  expect(focusKey(["a", "b"])).toBe(focusKey(["B", "A"]));
  expect(normalizeClaim("  Who won?? ")).toBe("who won");
});

test("researchStats counts per group, most recent first", () => {
  const db = freshDb();
  saveNotes(db, "-100", focusKey(["a"]), [aNote("q1", "a1", Date.now() - 10_000)]);
  saveNotes(db, "-100", focusKey(["b"]), [aNote("q2", "a2", Date.now())]);
  saveNotes(db, "-200", focusKey(["c"]), [aNote("q3", "a3", Date.now() - 5_000)]);

  const stats = researchStats(db);
  expect(stats).toHaveLength(2);
  expect(stats.find((row) => row.chatId === "-100")?.total).toBe(2);
  expect(stats[0]?.chatId).toBe("-100"); // latest overall
  expect(stats[1]?.latest).toBeLessThan(stats[0]?.latest ?? 0);
});

test("researchStats pagination is optional but always bounded", () => {
  const db = freshDb();
  for (let i = 0; i < 5; i++) {
    saveNotes(db, `-${100 + i}`, focusKey(["x"]), [aNote(`q${i}`, "a", Date.now() - i)]);
  }

  // Defaults: all rows (under the cap).
  expect(researchStats(db)).toHaveLength(5);
  // Page size is honoured…
  expect(researchStats(db, { limit: 2 })).toHaveLength(2);
  // …and offset walks the result set.
  expect(researchStats(db, { limit: 2, offset: 2 })).toHaveLength(2);
  expect(researchStats(db, { limit: 2, offset: 4 })).toHaveLength(1);
  // Out-of-range offset returns nothing rather than erroring.
  expect(researchStats(db, { offset: 99 })).toHaveLength(0);
  // The cap cannot be disabled, only shrunk: a huge limit is clamped to 200.
  expect(researchStats(db, { limit: 1e9 })).toHaveLength(5);
  // Garbage falls back to the defaults, never an unbounded query.
  expect(researchStats(db, { limit: -3, offset: "nope" as unknown as number })).toHaveLength(5);
});

test("the loop searches, re-plans and stops at done", async () => {
  const db = freshDb();
  const searched: string[] = [];
  const tools = {
    search: async (query: string) => {
      searched.push(query);
      return [
        {
          title: "Messi fit",
          url: "https://espn.com/match",
          snippet: "Messi is available after his card was rescinded",
        },
      ];
    },
    read: async () => ({ title: "Page", text: "page body" }),
  };
  const decisions: StepDecision[] = [
    { action: "search", think: "check messi", queries: ["messi red card 2026"] },
    {
      action: "done",
      think: "all verified",
      findings: "- messi: available, card rescinded\n- neymar: unknown",
    },
  ];
  let calls = 0;
  const decide = async (_context: StepContext): Promise<StepDecision> =>
    decisions[calls++] ?? { action: "done", think: "fallback" };

  const result = await think({
    db,
    chatId: "-100",
    focus: ["messi red card status"],
    model: null as never,
    history: [{ author: "alice", content: "they will lose, messi got a red card" }],
    budget: defaultBudget(),
    tools,
    decide,
  });

  expect(searched).toEqual(["messi red card 2026"]);
  expect(result.steps).toBe(2);
  expect(result.queries).toEqual(["messi red card 2026"]);
  // Search note + distilled summary.
  expect(result.notes).toHaveLength(2);
  expect(result.notes[0]?.question).toBe("messi red card 2026");
  expect(result.notes[0]?.answer).toContain("card was rescinded");
  expect(result.notes[1]?.question).toBe("verified summary");
  expect(result.notes[1]?.answer).toContain("neymar: unknown");

  // The run is persisted and served from cache next time.
  expect(freshNotes(db, "-100", focusKey(["messi red card status"]), 60_000)).toHaveLength(2);
});

test("the loop budgets queries and never repeats one", async () => {
  const db = freshDb();
  const tools = {
    search: async () => [{ title: "t", url: "https://a.example", snippet: "s" }],
    read: async () => null,
  };
  // Keeps issuing the same two queries — must be capped at 3 total.
  const decide = async (): Promise<StepDecision> => ({
    action: "search",
    think: "again",
    queries: ["q one", "q ONE ", "q two", "q three"],
  });

  const result = await think({
    db,
    chatId: "-100",
    focus: ["a claim"],
    model: null as never,
    history: [],
    budget: defaultBudget({ maxSteps: 10, maxQueries: 3 }),
    tools,
    decide,
  });

  expect(result.queries).toEqual(["q one", "q two", "q three"]);
});

test("the loop returns what it has when the deadline already passed", async () => {
  const db = freshDb();
  const decide = async (): Promise<StepDecision> => {
    throw new Error("must not be called");
  };
  const result = await think({
    db,
    chatId: "-100",
    focus: ["a claim"],
    model: null as never,
    history: [],
    budget: defaultBudget({ deadlineMs: Date.now() - 1 }),
    decide,
  });
  expect(result.steps).toBe(0);
  expect(result.notes).toHaveLength(0);
});

test("a cached claim set is reused instead of re-searching", async () => {
  const db = freshDb();
  const key = focusKey(["messi red card status"]);
  saveNotes(db, "-100", key, [aNote("messi red card", "card rescinded")]);

  const tools = { search: async () => [], read: async () => null };
  const decide = async (): Promise<StepDecision> => ({
    action: "done",
    think: "cached",
    findings: "cached",
  });

  const result = await think({
    db,
    chatId: "-100",
    focus: ["messi red card status"],
    model: null as never,
    history: [],
    budget: defaultBudget(),
    tools,
    decide,
  });

  expect(result.notes).toHaveLength(2); // cached note + the done summary
  expect(result.queries).toHaveLength(0);
});

test("budgetFrom maps the app config", () => {
  expect(budgetFrom(baseConfig)).toEqual({
    maxSteps: 3,
    maxQueries: 3,
    maxReads: 2,
    deadlineMs: expect.any(Number),
    freshMs: 6 * 60 * 60 * 1000,
  });
});
