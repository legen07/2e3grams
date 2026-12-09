import { log } from "../logger.ts";

/**
 * Keyless web primitives for the thinking loop: a DuckDuckGo HTML search and a
 * plain-fetch page reader. No API keys, no scraping service, no new
 * dependencies — both degrade to "nothing found" when the web pushes back, so
 * the loop never crashes a reply over a missing page.
 *
 * Tool shape lifted from jina-ai/node-DeepResearch (`tools/jina-search.ts`,
 * `tools/read.ts`), which does the same two operations against Jina's paid
 * endpoints. Here both are keyless, so 2e3grams needs zero new credentials.
 */

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface PageContent {
  title: string | null;
  text: string;
}

const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const FETCH_TIMEOUT_MS = 12_000;
export const SNIPPET_CHARS = 400;
export const PAGE_CHARS = 3_500;
const MAX_TITLE_CHARS = 120;

/** Shortens a body and collapses whitespace so prompts stay compact. */
function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/**
 * Canonicalizes a URL the way the loop needs it: resolves protocol-relative
 * links, drops tracking params and the hash. Returns null when it isn't a URL
 * at all — callers skip those instead of ever following junk.
 */
export function normalizeUrl(raw: string): string | null {
  let url = raw.trim();
  if (!url) return null;
  if (url.startsWith("//")) url = `https:${url}`;
  if (!/^https?:\/\//i.test(url)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    parsed.hash = "";
    for (const key of [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "gclid",
      "fbclid",
    ]) {
      parsed.searchParams.delete(key);
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Unwraps the `duckduckgo.com/l/?uddg=<real url>` redirect links DDG issues. */
function unwrapRedirect(href: string): string | null {
  const absolute = href.startsWith("//") ? `https:${href}` : href;
  try {
    const parsed = new URL(absolute);
    if (parsed.hostname === "duckduckgo.com" && parsed.pathname === "/l/") {
      const target = parsed.searchParams.get("uddg");
      return target ? normalizeUrl(decodeURIComponent(target)) : null;
    }
    return normalizeUrl(absolute);
  } catch {
    return null;
  }
}

/**
 * HTML → plain text. Drops scripts, styles and head noise, turns block tags
 * into newlines, then decodes entities — `&amp;` last so the others survive.
 */
export function htmlToText(html: string): string {
  const bodyStart = /<body\b[^>]*>/i.exec(html);
  const body = bodyStart ? html.slice(bodyStart.index + bodyStart[0].length) : html;
  return body
    .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|ul|ol|table)\s*>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&apos;|&#039;/gi, "'")
    .replace(/&lt;|&#60;/gi, "<")
    .replace(/&gt;|&#62;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => fromCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => fromCode(Number.parseInt(code, 16)))
    .replace(/&amp;/gi, "&")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function fromCode(code: number): string {
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
}

/**
 * Searches DuckDuckGo's keyless HTML endpoint and returns title/url/snippet
 * triples. An empty array means "no results or rate-limited" — both are
 * survivable, the loop just goes `done` with honest unknowns.
 */
export async function webSearch(query: string): Promise<SearchResult[]> {
  const html = await fetchText(
    `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
    "text/html",
  );
  if (html === null) return [];
  // DDG answers scraping pressure with an interstitial, not an error status.
  if (/anomaly|captcha|too many requests/i.test(html.slice(0, 4_000))) {
    log.warn("search rate-limited", { query: oneLine(query, 60) });
    return [];
  }
  return parseResults(html);
}

/** Parses DuckDuckGo's HTML results page. Exported for tests. */
export function parseResults(html: string): SearchResult[] {
  const results: SearchResult[] = [];
  const seen = new Set<string>();
  const anchor = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchor.exec(html)) !== null) {
    const attrs = match[1] ?? "";
    if (!/class="[^"]*result__a/.test(attrs)) continue;
    const href = /href="([^"]+)"/.exec(attrs)?.[1];
    const url = href ? unwrapRedirect(href) : null;
    if (!url || seen.has(url)) continue;
    const title = oneLine(htmlToText(match[2] ?? ""), MAX_TITLE_CHARS);
    if (!title) continue;
    // The snippet anchor sits right after the title link inside the result block.
    const tail = html.slice(match.index + match[0].length, match.index + match[0].length + 4_000);
    const snippetHtml = /<a\b[^>]*class="[^"]*result__snippet"[^>]*>([\s\S]*?)<\/a>/i.exec(
      tail,
    )?.[1];
    const snippet = oneLine(htmlToText(snippetHtml ?? ""), SNIPPET_CHARS);
    if (!snippet) continue;
    seen.add(url);
    results.push({ title, url, snippet });
  }
  return results;
}

/** Fetches a URL as text, or null when it errors, times out, or is not textual. */
async function fetchText(url: string, expectedType: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
        "accept-language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      redirect: "follow",
    });
    if (!response.ok) {
      log.debug("fetch failed", { url: oneLine(url, 60), status: response.status });
      return null;
    }
    const type = response.headers.get("content-type") ?? "";
    if (!type.startsWith(expectedType) && !type.startsWith("text/plain")) return null;
    return await response.text();
  } catch (err) {
    log.warn("fetch failed", { url: oneLine(url, 60), error: String(err) });
    return null;
  }
}

/** Reads one page as plain text: its title plus the body, truncated. */
export async function fetchPage(url: string): Promise<PageContent | null> {
  const html = await fetchText(url, "text/html");
  if (html === null) return null;
  const titleHtml = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? null;
  const title = titleHtml ? oneLine(htmlToText(titleHtml), MAX_TITLE_CHARS) : null;
  const text = oneLineKeepLines(htmlToText(html), PAGE_CHARS);
  if (!text) return null;
  return { title, text };
}

/** Like `oneLine` but keeps newlines — pages are read as short multi-line excerpts. */
function oneLineKeepLines(text: string, max: number): string {
  const folded = text
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return folded.length > max ? `${folded.slice(0, max - 1)}…` : folded;
}
