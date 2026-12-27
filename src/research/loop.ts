import { type LanguageModel } from "ai";
import { z } from "zod";
import type { SqlDb } from "../db/driver.ts";
import type { AppConfig } from "../config.ts";
import { focusKey, freshNotes, saveNotes, type ResearchNote } from "../db/research.ts";
import { log } from "../logger.ts";
import { fetchPage, webSearch, type PageContent, type SearchResult } from "./tools.ts";
import { generateObjectTolerant } from "../ai/structured.ts";

/**
 * The thinking stage: before the account replies to a claim-bearing message,
 * this loop searches the web, reads pages, and re-searches until every claim
 * is verified or the budget runs out — so the reply lands on current facts
 * instead of stale training-time knowledge.
 *
 * ReAct loop pattern borrowed from jina-ai/node-DeepResearch (`src/agent.ts`):
 * one model call per step picks exactly one action — search, read, done — and
 * whatever was learned gets prepended to the next step's prompt. The same
 * mechanics travel with it: current date baked into the prompt, actions gated
 * off once exhausted, queries deduped against what was already tried, and an
 * absolute deadline. That repo spins up to a million tokens; this one stays
 * inside 2e3grams' light budget of three steps, three queries and two reads.
 */

export interface ResearchBudget {
  maxSteps: number;
  maxQueries: number;
  maxReads: number;
  /** Absolute epoch-ms deadline for the whole run. */
  deadlineMs: number;
  /** How long a note stays reusable by the same group. */
  freshMs: number;
}

export function budgetFrom(config: AppConfig): ResearchBudget {
  return {
    maxSteps: config.RESEARCH_MAX_STEPS,
    maxQueries: config.RESEARCH_MAX_QUERIES,
    maxReads: config.RESEARCH_MAX_READS,
    deadlineMs: Date.now() + config.RESEARCH_TIMEOUT_MS,
    freshMs: config.RESEARCH_NOTE_FRESH_MS,
  };
}

export interface ThinkInput {
  db: SqlDb;
  chatId: string;
  /** Claims the plan stage wants verified, as short search-ready phrases. */
  focus: string[];
  /** Cheaper model — the loop makes several small calls per run. */
  model: LanguageModel;
  /** Recent group memory, for context on what the claims are about. */
  history: { author: string | null; content: string }[];
  budget: ResearchBudget;
  /** Test seam: overrides the model that decides each step. */
  tools?: ResearchTools;
  /** Test seam: overrides how each step is decided. */
  decide?: (context: StepContext) => Promise<StepDecision>;
}

export interface ThinkResult {
  /** Cached notes first, then everything verified this run. */
  notes: ResearchNote[];
  /** Queries actually executed, for the operator log. */
  queries: string[];
  steps: number;
}

const MAX_BULLETS = 6;
const RESULTS_PER_QUERY = 5;

/** One step decision the model (or an injected test decider) returns. */
export type StepDecision = z.infer<typeof stepSchema>;

/** What a step is decided against — the exact prompt the model saw. */
export interface StepContext {
  system: string;
  prompt: string;
}

/** Search + read primitives. Injectable so tests run the loop offline. */
export interface ResearchTools {
  search: (query: string) => Promise<SearchResult[]>;
  read: (url: string) => Promise<PageContent | null>;
}

/** Production tools: keyless DuckDuckGo search and plain-fetch page reads. */
export const webTools: ResearchTools = {
  search: webSearch,
  read: fetchPage,
};

const stepSchema = z.object({
  action: z.enum(["search", "read", "done"]),
  think: z
    .string()
    .describe("One short sentence: what you still need to know before the person can reply."),
  queries: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "For 'search': concise keyword queries, one per claim or angle, with a recency hint ('2026', 'latest', 'today') when freshness matters. Never repeat a query already listed as tried.",
    ),
  read: z
    .array(z.number().int().nonnegative())
    .max(2)
    .optional()
    .describe("For 'read': indices into the numbered search-result list."),
  findings: z
    .string()
    .optional()
    .describe(
      "For 'done': up to 6 short bullets, one per claim, each stating what is currently true, with a date when known. Write 'unknown' for anything not verified — never guess.",
    ),
});

interface LoopState {
  notes: ResearchNote[];
  pool: SearchResult[];
  queries: string[];
  read: Set<string>;
  denySearch: boolean;
  denyRead: boolean;
}

function stamp(ts: number): string {
  return `${new Date(ts).toISOString().slice(0, 16)}Z`;
}

function renderTranscript(history: { author: string | null; content: string }[]): string {
  return history
    .slice(-8)
    .map((entry) => `${entry.author ?? "someone"}: ${entry.content}`)
    .join("\n");
}

function renderNotes(notes: ResearchNote[]): string {
  if (notes.length === 0) return "(nothing found yet)";
  return notes
    .map((note, index) => {
      const source = note.sourceTitle
        ? ` (source: ${note.sourceTitle}${note.sourceUrl ? `, ${note.sourceUrl}` : ""}, ${stamp(note.ts)})`
        : "";
      return `${index + 1}. ${note.question} → ${note.answer}${source}`;
    })
    .join("\n");
}

/** Only unread results, renumbered from 0 — the indices the model returns. */
function unreadResults(pool: SearchResult[], read: Set<string>): SearchResult[] {
  return pool.filter((result) => !read.has(result.url));
}

function systemPrompt(allowed: string[], budget: ResearchBudget): string {
  return `Current date and time: ${new Date().toISOString()}

You are the research stage of a person who hangs out in a Telegram group. The group is making claims about things that change — who is injured or suspended, who won, what launched, what something costs — and the person is about to reply. Your only job is to check those claims against the live web so the reply never states anything outdated.

Choose exactly one action from: ${allowed.join(", ")}.
- "search" — run web searches. Name the subject plus exactly what is asked, plus a recency hint when freshness matters. One query per claim or angle.
- "read" — open entries from the numbered search-result list to read the real pages.
- "done" — stop and write findings: up to ${MAX_BULLETS} short bullets, one per claim, each saying what is currently true, with a date when known. Use "unknown" for anything you could not verify.

Hard rules:
- You get ${budget.maxQueries} search queries and ${budget.maxReads} page reads in total, across all steps.
- Never repeat a query that was already tried, and never re-read a page that was already opened.
- When the web is unavailable or every claim is answered, pick "done" — do not loop for the sake of it.
- You are not writing the reply, only verifying facts. Never invent sources.`;
}

function userPrompt(input: ThinkInput, state: LoopState, allowed: string[]): string {
  const focus = input.focus.map((claim, index) => `${index + 1}. ${claim}`).join("\n");
  const open = unreadResults(state.pool, state.read);
  return [
    `Claims to verify before replying:\n${focus}`,
    `## What the web says so far\n${renderNotes(state.notes)}`,
    `## Search-result list (open with "read")\n${
      open.length > 0
        ? open.map((result, index) => `${index}. ${result.title} — ${result.url}`).join("\n")
        : "(none yet — search first)"
    }`,
    state.queries.length > 0 ? `Queries already tried: ${state.queries.join(", ")}` : "",
    `## Recent group conversation\n${renderTranscript(input.history)}`,
    `Choose one action from: ${allowed.join(", ")}.`,
  ]
    .filter((section) => section.length > 0)
    .join("\n\n");
}

/** Drops queries that are empty or already tried, case-insensitively. */
function dedupQueries(queries: string[], tried: string[]): string[] {
  const seen = new Set(tried.map((query) => query.trim().toLowerCase()));
  const fresh: string[] = [];
  for (const query of queries) {
    const clean = query.trim();
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    fresh.push(clean);
  }
  return fresh;
}

function noteFromSearch(query: string, results: SearchResult[]): ResearchNote {
  const top = results[0];
  return {
    question: query,
    answer: results
      .slice(0, RESULTS_PER_QUERY)
      .map((result) => `${result.title} — ${result.snippet}`)
      .join(" | "),
    sourceUrl: top ? top.url : null,
    sourceTitle: top ? top.title : null,
    ts: Date.now(),
  };
}

/**
 * Runs the bounded research loop for one claim set. Never throws: a failed
 * step, a blocked web, or a blown deadline all return whatever was verified
 * so far — the reply proceeds ungrounded rather than not at all.
 */
export async function think(input: ThinkInput): Promise<ThinkResult> {
  const key = focusKey(input.focus);
  const cached = freshNotes(input.db, input.chatId, key, input.budget.freshMs);
  if (cached.length > 0) {
    log.info("research reuse", { chat: input.chatId, key, notes: cached.length });
  }

  const state: LoopState = {
    notes: [...cached],
    pool: [],
    queries: [],
    read: new Set(),
    denySearch: false,
    denyRead: false,
  };
  const tools = input.tools ?? webTools;
  const freshNotesThisRun: ResearchNote[] = [];
  const budget = input.budget;
  let steps = 0;

  const decideStep = async (offered: string[]): Promise<StepDecision> => {
    const context: StepContext = {
      system: systemPrompt(offered, budget),
      prompt: userPrompt(input, state, offered),
    };
    if (input.decide) return input.decide(context);
    const result = await generateObjectTolerant({
      model: input.model,
      schema: stepSchema,
      system: context.system,
      prompt: context.prompt,
      temperature: 0.3,
      label: `research step ${steps}`,
    });
    if (result === null) throw new Error("no usable step decision from the model");
    return result;
  };

  const allowedActions = (): string[] => {
    const actions = ["done"];
    const hasUnread = unreadResults(state.pool, state.read).length > 0;
    if (
      !state.denySearch &&
      state.queries.length < budget.maxQueries &&
      Date.now() < budget.deadlineMs
    ) {
      actions.push("search");
    }
    if (
      !state.denyRead &&
      hasUnread &&
      state.read.size < budget.maxReads &&
      Date.now() < budget.deadlineMs
    ) {
      actions.push("read");
    }
    return actions;
  };

  while (steps < budget.maxSteps && Date.now() < budget.deadlineMs) {
    const offered = allowedActions();
    if (offered.length === 1) break; // only "done" is left — nothing more to do
    steps++;

    let step: StepDecision;
    try {
      step = await decideStep(offered);
    } catch (err) {
      log.warn("research step failed", { chat: input.chatId, step: steps, error: String(err) });
      break;
    }

    // The whole step decision — what the model still wanted to know, which
    // queries it picked, what it chose to read, what it concluded. Debug only:
    // the operator's replayable trace of the thinking loop.
    log.debug("research step", {
      chat: input.chatId,
      step: steps,
      action: step.action,
      think: step.think,
      queries: step.queries,
      read: step.read,
      findings: step.findings,
    });

    if (!offered.includes(step.action)) {
      // The model picked an action its budget had gated off — stop before a bad loop.
      log.debug("research step gated", {
        chat: input.chatId,
        step: steps,
        action: step.action,
        offered,
      });
      break;
    }

    if (step.action === "done") {
      const findings = (step.findings ?? "").trim();
      if (findings) {
        const summary: ResearchNote = {
          question: "verified summary",
          answer: findings,
          sourceUrl: null,
          sourceTitle: null,
          ts: Date.now(),
        };
        state.notes.push(summary);
        freshNotesThisRun.push(summary);
      }
      break;
    }

    if (step.action === "search") {
      const room = budget.maxQueries - state.queries.length;
      const queries = dedupQueries(step.queries ?? [], state.queries).slice(0, room);
      if (queries.length === 0) {
        state.denySearch = true; // nothing new left to ask — force read/done
        continue;
      }
      for (const query of queries) {
        if (Date.now() >= budget.deadlineMs) break;
        state.queries.push(query);
        const results = await tools.search(query);
        for (const result of results) {
          if (!state.pool.some((known) => known.url === result.url)) state.pool.push(result);
        }
        if (results.length > 0) {
          const note = noteFromSearch(query, results);
          state.notes.push(note);
          freshNotesThisRun.push(note);
        }
      }
      continue;
    }

    // "read"
    const open = unreadResults(state.pool, state.read);
    const room = budget.maxReads - state.read.size;
    const targets = (step.read ?? [])
      .map((index) => open[index])
      .filter((result): result is SearchResult => Boolean(result))
      .slice(0, room);
    if (targets.length === 0) {
      state.denyRead = true; // asked for pages that don't exist — force search/done
      continue;
    }
    for (const target of targets) {
      if (Date.now() >= budget.deadlineMs) break;
      state.read.add(target.url);
      const page = await tools.read(target.url);
      if (page === null || page.text.length === 0) continue;
      const note: ResearchNote = {
        question: page.title ?? target.title,
        answer: page.text,
        sourceUrl: target.url,
        sourceTitle: page.title ?? target.title,
        ts: Date.now(),
      };
      state.notes.push(note);
      freshNotesThisRun.push(note);
    }
  }

  if (freshNotesThisRun.length > 0) {
    saveNotes(input.db, input.chatId, key, freshNotesThisRun);
  }

  log.info("research done", {
    chat: input.chatId,
    key,
    steps,
    queries: state.queries,
    reads: state.read.size,
    notes: state.notes.length,
    cached: cached.length,
  });

  return { notes: state.notes, queries: state.queries, steps };
}
