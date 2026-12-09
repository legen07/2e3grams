import type { Database } from "bun:sqlite";
import { all, execute } from "./client.ts";

/**
 * One verified fact the thinking loop pulled from the web. `question` is the
 * query or claim it was produced for; `answer` is either joined search
 * snippets, a page excerpt, or a short summary the loop wrote itself.
 */
export interface ResearchNote {
  question: string;
  answer: string;
  sourceUrl: string | null;
  sourceTitle: string | null;
  ts: number;
}

interface ResearchRow {
  id: number;
  chat_id: string;
  focus_key: string;
  question: string;
  answer: string;
  source_url: string | null;
  source_title: string | null;
  ts: number;
}

function toNote(row: ResearchRow): ResearchNote {
  return {
    question: row.question,
    answer: row.answer,
    sourceUrl: row.source_url,
    sourceTitle: row.source_title,
    ts: row.ts,
  };
}

/** Collapses a claim into a dedup-friendly key ("Messi red card?!" → "messi red card"). */
export function normalizeClaim(claim: string): string {
  return claim
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Deterministic key for a claim set. A group re-litigating the same dispute
 * produces the same key and hits the cache; a new topic gets a fresh run.
 */
export function focusKey(claims: string[]): string {
  const keys = claims.map(normalizeClaim).filter(Boolean);
  return [...new Set(keys)].sort().join("|");
}

/** Persists freshly verified notes under the run's focus key. */
export function saveNotes(db: Database, chatId: string, key: string, notes: ResearchNote[]): void {
  for (const note of notes) {
    execute(
      db,
      `INSERT INTO research_notes (chat_id, focus_key, question, answer, source_url, source_title, ts)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      chatId,
      key,
      note.question,
      note.answer,
      note.sourceUrl,
      note.sourceTitle,
      note.ts,
    );
  }
}

/** Notes for this group + claim set that are still inside the reuse window, oldest first. */
export function freshNotes(
  db: Database,
  chatId: string,
  key: string,
  freshMs: number,
): ResearchNote[] {
  const rows = all<ResearchRow>(
    db,
    "SELECT * FROM research_notes WHERE chat_id = ? AND focus_key = ? AND ts >= ? ORDER BY ts ASC, id ASC",
    chatId,
    key,
    Date.now() - freshMs,
  );
  return rows.map(toNote);
}

/** Drops every research note for a chat. Returns the number of removed rows. */
export function forgetResearch(db: Database, chatId: string): number {
  return execute(db, "DELETE FROM research_notes WHERE chat_id = ?", chatId).changes;
}

/** Per-group research activity, for the `manage` CLI. Most active first. */
export interface ResearchStats {
  chatId: string;
  total: number;
  latest: number | null;
}

export function researchStats(db: Database): ResearchStats[] {
  return all<ResearchStats>(
    db,
    "SELECT chat_id AS chatId, COUNT(*) AS total, MAX(ts) AS latest FROM research_notes GROUP BY chat_id ORDER BY latest DESC",
  );
}
