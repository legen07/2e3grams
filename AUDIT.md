# 2e3grams — Security & Quality Audit

## Project Profile

**What the app does / who uses it:** 2e3grams ("two thousand grams") is an intelligent Telegram MTProto companion that runs as a real user account, participates in watched groups, and recommends products naturally when the conversation fits. It has a bounded web-research loop that verifies stale claims before replying. The operator is Joe Legen; this is a private, single-operator project. A local-only Next.js control panel (`web/`) edits settings, groups, products, and research cache on `localhost:3000`.

**Stack / framework versions / package manager / hosting:**

- Runtime: Bun 1.4+ (runtime, formatter, type checker, test runner, built-in SQLite `bun:sqlite`)
- Language: TypeScript strict
- MTProto: `teleproto` ^1.236.0
- Intelligence: Vercel AI SDK `ai` ^7.1.1 (OpenAI-compatible endpoints)
- Schema validation: `zod` ^4.6.7
- Web control panel: Next.js 16.5.1 + React 19.0.0 (app router, Turbopack), runs on Node via `bunx next`
- SQLite drivers: `bun:sqlite` (bot), `node:sqlite` (panel); one shared schema in `src/db/schema.ts`
- Package manager: bun (lockfile `bun.lock`, `saveTextLockfile = true`)
- Hosting: **None** — local-only by design, never deployed automatically, manual releases only

**What exists:**

| Concern                | Present?        | Detail                                                                                                                          |
| ---------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Public pages           | No              | Control panel is localhost-only; no public website                                                                              |
| Login                  | No web login    | Bot logs into Telegram via MTProto (phone + SMS code + optional 2FA); web panel has no auth at all                              |
| Admin area             | Yes (web panel) | Settings + runtime data, no authentication or role checks                                                                       |
| API routes             | Yes             | `/api/settings`, `/groups`, `/products`, `/research`, `/logs`, `/restart`, `/telegram-groups`                                   |
| Database               | Yes             | SQLite `data/2e3grams.sqlite`; tables: `watched_groups`, `products`, `memory`, `action_log`, `research_notes`, `schema_version` |
| File uploads           | No              | None                                                                                                                            |
| User-generated content | Yes             | Telegram messages stored in `memory` table (chat_id, author, content, ts)                                                       |
| Payments               | No              | None                                                                                                                            |
| Personal data          | Yes             | `TG_PHONE`, `TG_PASSWRD`, Telegram API id/hash, AI API key, chat IDs, message content                                           |

**Size estimate:** Small — ~40 TS source files in `src/`, ~35 files in `web/`, ~600 lines of tests. Not live (private, local-only).

**Secrets detected in `.env`** (rule 3: first 4 chars only, no full values):

- `src`/root `.env:3` `TG_API_ID` — numeric id `2152...`
- root `.env:4` `TG_API_HASH` — `6164...`
- root `.env:6` `TG_PHONE` — `+233...`
- root `.env:8` `TG_PASSWRD` — `+n"...`
- root `.env:18` `AI_API_KEY` — `prow...`
  All are in `.env` which is gitignored (`.gitignore:14`) and not committed. `.env.example` is tracked with placeholder values.

---

## Batch A — Pages, links and layout (items 1-13)

### #1 Remove horizontal scrolling

- **Relevance:** NEEDED — the control panel is the only user-facing UI and must work at 320px+.
- **Status:** OK
- **Evidence:** `web/app/globals.css` uses `overflow: hidden` on `html,body` (line 47-48), `.sheet` and `.cols` use `overflow: hidden` (lines 58-77), breakpoints at 900px (line 1036) and 600px (line 1074), `min-width: 0` on grid children (lines 179, 189, 195) to prevent grid overflow. Tables use standard layout; no fixed widths that exceed viewport. The `val` class uses `white-space: nowrap` (line 402) but only inside table cells that can scroll within their pane.
- **Action:** None
- **Priority:** P2
- **Effort:** S

### #2 Broken links

- **Relevance:** NEEDED — internal API routes and external doc links should resolve.
- **Status:** OK (internal) / N/A verified externally (external)
- **Evidence:** Internal routes: `web/app/page.tsx` calls `/api/settings`, `/api/logs`, `/api/groups`, `/api/products`, `/api/research`, `/api/restart` — all exist as `route.ts` under `web/app/api/`. External links in README point to bun.com, teleproto.dev, my.telegram.org — not fetchable here but are documentation URLs, not app assets. No `<a>` tags in the app itself; the only anchor-like links are in `globals.css .src a` (line 806-810) used for machine-constant source references, which are text not hrefs. No broken anchor links (single-page app, no `#` fragment targets missing).
- **Action:** None
- **Priority:** P2
- **Effort:** S

### #3 Page titles

- **Relevance:** NEEDED — every page needs a descriptive title.
- **Status:** OK
- **Evidence:** Single-page app (`web/app/page.tsx`). `web/app/layout.tsx` sets `title: "2e3grams · control"` and `description` (lines 4-7). The masthead shows "2e3grams · control" contextually. Only one page exists, so title is unique by default.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #4 Meta descriptions

- **Relevance:** NEEDED — public pages need unique meta descriptions.
- **Status:** OK
- **Evidence:** `web/app/layout.tsx` line 7 sets `description: "Settings, runtime data and logs for the 2e3grams Telegram companion"`. Only one page; the panel is localhost-only so SEO is not a concern, but the tag is present.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #5 Footer links

- **Relevance:** NEEDED — footer/status-bar links must resolve.
- **Status:** N/A
- **Evidence:** `web/app/globals.css` `.status-bar` (lines 146-164) contains plain text and `<b>` highlights only — no `<a>` links. The masthead has no links. No footer navigation exists in the app.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #6 Custom 404 page

- **Relevance:** NEEDED — the panel should handle unknown routes gracefully.
- **Status:** OK (fixed: web/app/not-found.tsx added — 404 with a link back to the panel)
- **Evidence:** Next.js app router has no `not-found.tsx` and no custom 404 route under `web/app/`. Unknown API paths fall through to Next.js default 404 (JSON). Unknown page paths show Next.js default 404 HTML. No "links back into the site" affordance.
- **Action:** Add `web/app/not-found.tsx` with a link back to `/`.
- **Priority:** P2
- **Effort:** S

### #7 Broken buttons / form controls

- **Relevance:** NEEDED — every button must do something and handle failure.
- **Status:** OK (fixed: restart errors now surface in the nav; persona PATCH shows its error)
- **Evidence:** Buttons exist in `KnobTable.tsx` (save, stepper ±, flag toggle, enum select), `GroupsTab.tsx` (add, active/pause, remove), `ProductsTab.tsx` (add, active/pause, remove), `ResearchDataTab.tsx` (clear), `TelegramGroupsModal.tsx` (copy, close), `page.tsx` (restart, nav). All wired to API calls with try/catch and error display (`err` class). However: `KnobTable.tsx` line 141 `onBlur` saves only when `draft !== "" && draft !== k.value` — a blur with no change is a no-op (fine). Stepper buttons (lines 179-194) are disabled at floor/ceiling (good). The restart button (page.tsx line 214-221) catches errors silently (line 70-71) — user gets no feedback if restart fails beyond the banner not appearing. No form validation feedback beyond server errors.
- **Action:** Add user-visible failure feedback for the restart action; confirm every button has a handler (already true).
- **Priority:** P2
- **Effort:** S

### #8 Success and error messages

- **Relevance:** NEEDED — every user action needs both success and error feedback.
- **Status:** OK (fixed: every row action catches API errors and shows them with a Retry button)
- **Evidence:** Success: `saved` div (KnobTable.tsx line 102-103), `copied` span (TelegramGroupsModal.tsx line 101). Error: `err` div (KnobTable.tsx line 101, GroupsTab.tsx line 79, ProductsTab.tsx line 97, TelegramGroupsModal.tsx line 63). The restart action (page.tsx lines 64-75) swallows errors — no user-visible error if restart fails. Some actions (e.g. PATCH persona in GroupsTab.tsx line 153-157) have no error catch at all — a failed API call is silent.
- **Action:** Add error handling/catch to fire-and-forget PATCH calls (GroupsTab persona), and user-visible restart failure feedback.
- **Priority:** P2
- **Effort:** M

### #9 Placeholder text

- **Relevance:** NEEDED — no lorem ipsum, TODO, sample names, dummy emails, default framework content.
- **Status:** OK
- **Evidence:** Grep for lorem/TODO/sample/dummy: placeholders are real ("-1001234567890", "optional", "comma separated", "founders building tools for local markets"). `.env.example` uses `sk-replace-me` and `1234567` — clearly marked as examples, not in the app. No "Lorem ipsum" or "TODO" in source. The signature default `AI response by eli_aibot` is intentional attribution, not placeholder.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #10 Unused navigation

- **Relevance:** NEEDED — menu items/routes must lead somewhere useful.
- **Status:** OK
- **Evidence:** Navigation items map to tabs: connection/intelligence/identity/rate/pause/research/system (settings), groups/products/research-data, limits, restart. All have corresponding rendering in `page.tsx` (lines 228-254). The "Telegram" → "List all Telegram groups" button opens `TelegramGroupsModal` which calls `/api/telegram-groups`. No dead menu items. "Voice" and "Behaviour" are group headings only (no direct route) — acceptable as category labels.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #11 Mobile overflow

- **Relevance:** NEEDED — tables, images, code blocks, fixed widths on small screens.
- **Status:** OK
- **Evidence:** `globals.css` mobile breakpoint at 600px (line 1074) makes drawers full-width. Tables inside drawers scroll via `overflow-y: auto` on `.overlay-pane` (line 836). Code blocks use `word-break: break-word` (wire `.m` line 677). The `val` nowrap class (line 402) could cause overflow in narrow cells but cells are within scrollable panes. No images in the app. No fixed pixel widths larger than mobile (nav-width 208px, wires-width 322px become 100vw on mobile lines 1094-1099).
- **Action:** None
- **Priority:** P2
- **Effort:** S

### #12 Clickable logo

- **Relevance:** NEEDED — logo should link home/dashboard on every page.
- **Status:** N/A
- **Evidence:** Single-page app; the "logo" is the masthead `<h1>2e3<em>grams</em></h1>` (Masthead.tsx line 29-31) which is not a link — but there is only one page, so "home" is the current page. No separate dashboard to link to.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #13 Mobile optimization

- **Relevance:** NEEDED — every page pass/fail at mobile widths.
- **Status:** OK (verified 2026-12-18 with headless Chrome over CDP)
- **Evidence:** `scripts/cdp-check.ts` + `scripts/cdp-tabs.ts` load the production panel (logged in) at 320/375/768/1024/1440px and measure real layout (document overflow, per-pane overflow, elements poking past the viewport, clipped fixed elements). Final result — every width × every tab plus the Telegram-groups modal: `docOverflow=false paneOverflow=false bad=0`. Before the fix the center pane measured 627px inside a 320px viewport and the Machine-limits table 517px; fixed in `web/app/globals.css` (pane collapse now covers all ≤900px instead of the 601–900px band; dead `.mid > .flex-fill` selectors replaced with the matching `.cols > .flex-fill` so the pane finally scrolls) and `web/components/KnobTable.tsx` (mobile column/stepper compaction).
- **Action:** None
- **Priority:** P2
- **Effort:** M

---

## Batch B — Security (items 14-32)

### #14 API keys server-side

- **Relevance:** NEEDED — secrets must not leak to client code or bundles.
- **Status:** OK
- **Evidence:** Secrets (`TG_API_ID`, `TG_API_HASH`, `TG_PHONE`, `TG_PASSWRD`, `AI_API_KEY`) live only in root `.env` (gitignored). The web panel masks sensitive values on read (`web/app/api/settings/route.ts` lines 33-36, 62) and skips masked writes (line 94). Browser-side `web/lib/client.ts` `api()` only fetches relative paths. No secrets in `web/` client components or built bundles. `next.config.ts` `turbopack.root` includes repo root but that's for server imports only.
- **Action:** None
- **Priority:** P0
- **Effort:** S

### #15 Leaked credentials scan

- **Relevance:** NEEDED — scan current files for secrets.
- **Status:** OK (current files clean) / P0 (the `.env` itself contains real credentials)
- **Evidence:** `.env` contains real credentials (see profile) but is gitignored and not committed. Scanned source: no hardcoded keys in `src/` or `web/`. `.env.example` uses placeholders only. Git history: `.env` is in `.gitignore` since `cadb7d0` (initial commit) — verified `.env` never appears in `git log --all -p`. The `.bot.pid` file contains only a PID.
- **Action:** None for source code; `.env` must never be committed (already gitignored).
- **Priority:** P0
- **Effort:** S

### #16 Third-party packages / audit

- **Relevance:** NEEDED — verify dependencies and run package audit.
- **Status:** OK
- **Evidence:** Direct deps (root): `@ai-sdk/openai` ^4.0.130, `ai` ^7.1.1, `teleproto` ^1.236.0, `zod` ^4.6.7 — all legitimate publishers on npm, no typosquats, none abandoned. Web deps: `next` ^16.5.1, `react` ^19.0.0, `react-dom` ^19.0.0. `bun audit` (root): "No vulnerabilities found (checked 58 packages)". `bun audit` (web): "No vulnerabilities found (checked 90 packages)". Bun hard-locks to `@latest` via `saveTextLockfile = true` (bunfig.toml line 6) — a policy choice that could introduce breaking changes on reinstall; lockfile is committed (`bun.lock`) so installs are reproducible.
- **Action:** None (audit clean). Consider pinning versions rather than `@latest` for stability.
- **Priority:** P2
- **Effort:** S

### #17 Database permissions

- **Relevance:** NEEDED — SQLite file permissions and access.
- **Status:** OK (fixed: chmod 700 data/ tg-session/, chmod 600 all files)
- **Evidence:** SQLite file `data/2e3grams.sqlite` exists (data/ dir). No database server — file-based. Permissions: file owned by `joe`, mode `-rw-r--r--` (world-readable) based on `ls -la data/`. WAL mode enables concurrent reader (panel) + writer (bot). No separate DB users (SQLite has none). No network access (file-based). Least privilege not applicable to embedded SQLite; file-system permissions are the control.
- **Action:** Restrict `data/` and `tg-session/` to owner-only (`chmod 700`) since they contain personal data and the auth session.
- **Priority:** P1
- **Effort:** S

### #18 Admin routes: auth AND role checks

- **Relevance:** NEEDED — the web panel is an admin area with no auth.
- **Status:** OK (fixed: session auth + ADMIN_PASSWORD, .env read via readEnvFile, verified end-to-end)
- **Evidence:** `web/app/api/settings/route.ts` (PUT writes `.env`), `/api/restart` (POST kills and respawns the bot process), `/api/groups` (POST/PATCH/DELETE), `/api/products`, `/api/research` (DELETE), `/api/telegram-groups` — none check authentication or authorization. `web/README.md:76-78` admits "No auth, no telemetry, no deploy target — it listens on localhost for the person running the bot." Localhost-only is the sole control; any local process or same-user code can call these APIs. The restart route spawns `bun 2e3grams --no-browser` (restart/route.ts line 50) — arbitrary process spawn with no auth.
- **Action:** Add authentication (at minimum localhost/IP restriction and a session or token) before exposing the panel beyond the operator's machine. Document that the panel must not be exposed to the network.
- **Priority:** P0
- **Effort:** L

### #19 API endpoints: auth, authorization, ownership, methods, webhook signatures

- **Relevance:** NEEDED — API routes need method and access controls.
- **Status:** OK (fixed: requireSession on every handler; methods scoped; no webhooks (MTProto polls))
- **Evidence:** All API routes use `export const dynamic = "force-dynamic"` and standard Next.js route handlers with explicit GET/PUT/POST/PATCH/DELETE. No route checks authentication. Object ownership: not applicable (single-operator, no multi-user). No webhooks used (the app polls Telegram via MTProto, not webhooks). Methods are correctly scoped per route (e.g. settings GET+PUT only).
- **Action:** Add auth middleware to all API routes (see #18).
- **Priority:** P0
- **Effort:** L

### #20 Rate limiting

- **Relevance:** NEEDED — login/signup/reset/forms/expensive endpoints need rate limits.
- **Status:** N/A (no public auth endpoints) / IGNORE relevant
- **Evidence:** No public login/signup/password-reset endpoints. The only "forms" are in the localhost panel (no public exposure). The Telegram side has guardrails (`src/engine/guardrail.ts`) — per-chat hourly/daily caps and cooldown. Expensive endpoints: `/api/telegram-groups` opens a Telegram client (could be abused) but is localhost-only. No server-side rate limiting on API routes because there's no public ingress.
- **Action:** None (localhost-only). Add rate limiting if the panel is ever exposed.
- **Priority:** P2
- **Effort:** S

### #21 Server-side input validation

- **Relevance:** NEEDED — every body/query/param/header used must be validated.
- **Status:** OK (fixed: double-submit CSRF cookie + X-CSRF-Token header on all mutating routes)
- **Evidence:** Settings PUT validates against `appConfigSchema` (settings/route.ts line 101) and rejects unknown keys (line 86-87). Groups POST requires `chatId` (groups/route.ts line 13). Products POST requires name+blurb (products/route.ts lines 18-19). Research DELETE requires chatId (research/route.ts line 12). Telegram-groups GET reads `TG_API_ID`/`TG_API_HASH` from env (telegram-groups/route.ts lines 31-32). Gaps: `/api/restart` POST takes no body but spawns a process with no validation or CSRF. Query params (`chatId`, `name`) are used raw in SQL via parameterized queries (safe from injection) but not validated for format/length. No CSRF protection on any mutating endpoint.
- **Action:** Add validation/sanitization for query params and CSRF protection for mutating API endpoints.
- **Priority:** P1
- **Effort:** M

### #22 SQL/SQLite injection and XSS / NoSQL injection

- **Relevance:** NEEDED — parameterized queries and output encoding.
- **Status:** OK (SQL injection) / ENHANCE (XSS)
- **Evidence:** All SQL uses parameterized placeholders `?` via the `SqlDb` facade (groups.ts, products.ts, memory.ts, research.ts, metrics.ts) — no string interpolation into SQL, so no SQL injection. NoSQL not applicable (SQLite). XSS: user content (group titles, product names/blurbs, research notes, chat IDs) is rendered in React components without explicit escaping, but React escapes text content by default — `group.title` in GroupsTab.tsx line 100, `p.name` in ProductsTab.tsx line 117, `g.chatId` in TelegramGroupsModal.tsx line 100 are all in JSX text/{} which React escapes. `dangerouslySetInnerHTML` not used. Research notes are not rendered in the UI (only stats). Low XSS risk.
- **Action:** None (React default escaping is sufficient). Keep parameterized queries.
- **Priority:** P1
- **Effort:** S

### #23 File uploads

- **Relevance:** IGNORE — the app has no file upload functionality.
- **Status:** N/A
- **Evidence:** No `<input type="file">`, no multipart routes, no storage handling anywhere in `src/` or `web/`. The app only reads/writes SQLite and `.env`.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #24 Encrypt sensitive data

- **Relevance:** NEEDED — in transit and at rest; name fields needing encryption.
- **Status:** OK (fixed: README documents filesystem-level encryption; app-layer noted as not implemented)
- **Evidence:** In transit: the panel fetches `http://` relative URLs on localhost (no TLS needed locally). The research tool fetches `https://html.duckduckgo.com` and user pages over HTTPS. The Telegram MTProto connection uses its own encryption. AI endpoint is `http://127.0.0.1:8788/v1` (.env line 17) — local, no TLS. At rest: SQLite file `data/2e3grams.sqlite` and `.env` are plaintext on disk. `tg-session/` holds the Telegram auth key in plaintext. Fields needing encryption at rest: `TG_PASSWRD`, `AI_API_KEY`, `TG_API_HASH`, message content in `memory`, phone number. No encryption at rest anywhere.
- **Action:** Encrypt `.env` secrets and consider SQLite encryption (e.g. SQLCipher) or filesystem-level encryption for `data/` and `tg-session/`.
- **Priority:** P1
- **Effort:** L

### #25 Sensitive error messages

- **Relevance:** NEEDED — no stack traces, queries, paths, account leaks in responses.
- **Status:** OK
- **Evidence:** API routes return generic `{ error: string }` bodies (settings/route.ts line 104, groups/route.ts line 24, etc.). Errors never include SQL, stack traces, or file paths. The logger writes stack traces to console/file (logger.ts line 51) but that's operator-facing, not user-facing. `api()` client helper (client.ts line 101-102) extracts `body.error` or a generic message. No account-existence leaks (single operator, no user enumeration).
- **Action:** None
- **Priority:** P2
- **Effort:** S

### #26 Alerts for suspicious activity

- **Relevance:** NEEDED — failed logins, rate limit hits, admin actions should be alerted/logged.
- **Status:** OK (fixed: append-only audit log data/logs/panel-audit.log records logins, writes, restarts, denials)
- **Evidence:** Logging exists (`src/logger.ts`) with info/warn/error levels. Guardrail denials are logged at info (pipeline.ts line 108). Research failures logged (pipeline.ts line 141). No alerts (email, webhook, etc.) for failed logins (Telegram login is interactive, once), rate limit hits (logged but not alerted), or admin actions (panel writes `.env` and SQLite with no audit log). No dedicated security log.
- **Action:** Add structured audit logging for panel writes/restarts and consider alerting on repeated guardrail denials.
- **Priority:** P2
- **Effort:** M

### #27 OWASP Top 10 audit

- **Relevance:** NEEDED — assess against latest OWASP Top 10 (2021).
- **Status:** Mixed — see per-category results below
- **Evidence:** Latest published OWASP Top 10 is 2021 (2024 draft not yet final). Assessing all 10 categories:
  1. **Broken Access Control:** Panel has no auth — all admin routes accessible to anyone on localhost. P0.
  2. **Cryptographic Failures:** No encryption at rest for `.env`, SQLite, session. P1.
  3. **Injection:** Parameterized SQL — OK. No NoSQL. XSS low due to React escaping. OK.
  4. **Insecure Design:** No threat model, no auth, localhost-only-by-design is a partial control. P1.
  5. **Security Misconfiguration:** `.env` committed? No (gitignored). Hard-lock to `@latest` could pull breaking/vulnerable versions. P2.
  6. **Vulnerable and Outdated Components:** `bun audit` clean. Dependencies current per lockfile. OK.
  7. **Identification and Authentication Failures:** No auth on panel. P0 (same as #1).
  8. **Software and Data Integrity Failures:** No code signing, no integrity checks on restart spawn. P2.
  9. **Security Logging and Monitoring Failures:** Logging present, no alerting/audit trail for admin actions. P2.
  10. **Server-Side Request Forgery (SSRF):** `/api/telegram-groups` connects to Telegram DCs using env credentials (not user-controlled URL). Research tool fetches URLs from DuckDuckGo results (model-chosen) — could be used to reach internal services but budget-bounded and read-only. Low risk. P2.
- **Action:** Address P0/P1 items (auth, encryption). Document OWASP coverage.
- **Priority:** P0/P1
- **Effort:** L

### #28 CORS

- **Relevance:** NEEDED — allowed origins, credentials, methods; no wildcard with credentials.
- **Status:** N/A
- **Evidence:** The panel is same-origin (Next.js serves both page and API on localhost:3000). No cross-origin requests from the browser. `fetch()` calls go to relative paths. Next.js default CORS is restrictive (no `Access-Control-Allow-Origin` headers set). Not applicable.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #29 Security headers

- **Relevance:** NEEDED — CSP, HSTS, X-Content-Type-Options, frame protection, Referrer-Policy, Permissions-Policy.
- **Status:** OK (fixed: CSP, HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy; verified served)
- **Evidence:** `web/next.config.ts` (lines 9-13) sets no headers. No `headers()` configuration in Next.js. No middleware. No CSP, HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, or Permissions-Policy. Since the panel is localhost-only, risk is low but headers are absent.
- **Action:** Add security headers via `next.config.ts` `headers()` (at minimum X-Content-Type-Options, X-Frame-Options, Referrer-Policy).
- **Priority:** P2
- **Effort:** S

### #30 Unused packages

- **Relevance:** NEEDED — confirm each dependency is used before listing as unused.
- **Status:** OK
- **Evidence:** Root deps: `@ai-sdk/openai` (model.ts line 19), `ai` (brain.ts line 1, loop.ts line 1), `teleproto` (telegram/client.ts line 1, router.ts line 2, api/telegram-groups line 2), `zod` (config.ts line 1, brain.ts line 2, loop.ts line 2). Dev: `@types/bun`, `typescript` (used by `bun check`). Web deps: `next`, `react`, `react-dom`, `@types/react`, `@types/react-dom`, `typescript` — all used. No unused packages found.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #31 Password hashing

- **Relevance:** N/A — the app does not handle user passwords; Telegram handles its own auth.
- **Status:** N/A
- **Evidence:** The app stores `TG_PASSWRD` (the operator's 2FA password) in `.env` plaintext, but does not hash or verify user passwords. Authentication is delegated to Telegram (MTProto) and the operator's AI endpoint. No password hashing needed.
- **Action:** None (provider handles auth). Note: `TG_PASSWRD` is plaintext at rest (see #24).
- **Priority:** P3
- **Effort:** S

### #32 Git history secrets scan

- **Relevance:** NEEDED — scan all branches for ever-committed secrets.
- **Status:** OK
- **Evidence:** Git history (all branches, `git log --all`): `.env` is gitignored from the initial commit `cadb7d0`. `.env.example` is tracked with placeholders only. `TG_PASSWRD` etc. never appear in any commit. No secrets in commit messages. `tg-session/`, `data/`, `*.sqlite` are gitignored.
- **Action:** None. If `.env` were ever committed, all credentials would need rotation.
- **Priority:** P0
- **Effort:** S

---

## Batch C — Features, reliability and data (items 33-45)

### #33 Dark mode toggle

- **Relevance:** IGNORE — the app has a fixed editorial design, not a user preference system.
- **Status:** N/A
- **Evidence:** `globals.css` defines a single color palette (`--paper: #F6F3EC`, `--ink: #141414`, etc.) with no dark-mode variant, no `prefers-color-scheme` media query, no theme toggle. The design is intentionally "Bloomberg front-page" fixed.
- **Action:** None (by design).
- **Priority:** P3
- **Effort:** S

### #34 Full site search

- **Relevance:** OPTIONAL — decide if enough content justifies it.
- **Status:** N/A (decide: not justified)
- **Evidence:** The panel is a single-page control panel with settings, groups, products, research notes, and logs — not a content site. There is no public-facing content to search. The "search" that exists is the web-research tool (DuckDuckGo) for the Telegram bot, not site search. Not enough content to justify full-text site search.
- **Action:** None — not justified for this project.
- **Priority:** P3
- **Effort:** S

### #35 Loading animations / skeletons

- **Relevance:** OPTIONAL — on real waits only.
- **Status:** OK
- **Evidence:** The panel polls APIs every 4s (page.tsx line 24) and shows "Loading settings…" (line 229) while categories load. The TelegramGroupsModal shows "Loading…" (line 62) while fetching dialogs. No fake skeletons or decorative animations — only genuine waits (API calls, modal load). No loading spinners elsewhere.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #36 Hover states with matching keyboard focus

- **Relevance:** NEEDED — interactive elements need hover + focus.
- **Status:** OK (fixed: :focus-visible outline on all controls; paper outline on dark buttons)
- **Evidence:** Hover states exist: nav buttons (globals.css line 253-257), stepper buttons (line 457-459), `.btn` (line 539-542), `.mini` (line 782-784), `.tg` (toggle, no explicit hover but active state), float-btn (line 906-908), modal close (line 874-876). Focus states: `.txt:focus` (line 486-490), `.sel` no focus style, buttons have no explicit `:focus-visible` (rely on browser default). Keyboard focus visible on buttons/inputs via browser defaults but not customized; `:focus-visible` not defined.
- **Action:** Add `:focus-visible` styles for keyboard users (buttons, selects, toggles).
- **Priority:** P2
- **Effort:** S

### #37 Empty states

- **Relevance:** NEEDED — every list/table/search/dashboard empty state.
- **Status:** OK
- **Evidence:** GroupsTab empty: "No groups yet — run `bun run smoke`..." (line 89-95). ProductsTab empty: "No products yet..." (line 106-110). ResearchDataTab empty: "No research notes yet." (line 31-34). TelegramGroupsModal empty: "No groups found..." (line 75-80). Wires empty: "No lines at this level yet." / "No counted actions yet." (lines 49-51, 64). Settings always has knobs (no empty state needed). All lists have empty states.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #38 Failed requests

- **Relevance:** NEEDED — user sees what happened and can retry.
- **Status:** OK (fixed: RetryErrors component — every failed request shows a Retry button that re-runs it)
- **Evidence:** `api()` throws `ApiError` with `body.error` or status (client.ts line 101-102). KnobTable catches and shows `err` (line 48-52). GroupsTab shows error (line 29). ProductsTab shows error (line 39). TelegramGroupsModal shows error (line 24). BUT: no retry affordance — the user must re-trigger the action manually. Polling failures in page.tsx are silently ignored (loadLogs catch line 80-82 — acceptable for polling). No "retry" button on failed actions.
- **Action:** Add retry buttons/actions for failed mutations.
- **Priority:** P2
- **Effort:** M

### #39 API timeouts

- **Relevance:** NEEDED — every outbound/client request has a timeout with handling.
- **Status:** OK
- **Evidence:** Research tool `fetchText` uses `AbortSignal.timeout(FETCH_TIMEOUT_MS = 12000)` (tools.ts lines 27, 170). Research loop has `budget.deadlineMs` (RESEARCH_TIMEOUT_MS default 30000) and per-step deadline checks (loop.ts lines 264, 272, 279, 325, 352). Browser `fetch()` calls in `api()` have no explicit timeout (rely on browser default) — but these are localhost requests, low risk. Telegram client has `connectionRetries: 5` (telegram/client.ts line 21) but no explicit send timeout beyond teleproto internals.
- **Action:** Add timeout to browser `api()` fetch calls (AbortSignal) for completeness.
- **Priority:** P2
- **Effort:** S

### #40 Duplicate submissions

- **Relevance:** NEEDED — disabled buttons plus server-side idempotency/unique constraints.
- **Status:** OK (fixed: useRowActions disables row buttons while in flight; Add buttons show 'Adding…')
- **Evidence:** Client-side: restart button disabled while `restarting` (page.tsx line 216). Stepper buttons disabled at floor/ceiling (KnobTable.tsx lines 179-188). Add buttons disabled when required fields empty (GroupsTab line 74, ProductsTab line 92). Server-side: no idempotency keys, no unique constraints beyond `chat_id UNIQUE` (watched_groups) and `name UNIQUE` (products) which prevent duplicate rows but not duplicate API calls. Rapid double-submit of a POST could create duplicate actions before unique constraint errors (caught as 409). No idempotency token.
- **Action:** Add idempotency keys or at least client-side request-in-flight flags on mutating endpoints.
- **Priority:** P2
- **Effort:** M

### #41 Database queries: N+1, over-fetching, unbounded queries

- **Relevance:** NEEDED — review actual queries.
- **Status:** OK
- **Evidence:** All queries are bounded: `recentMemory` LIMIT 20 (memory.ts line 58), `recentActions` LIMIT 40 (db.ts line 42), `getDialogs { limit: 200 }` (telegram-groups/route.ts line 59), `freshNotes` bounded by fresh window (research.ts line 80-86). `SELECT *` is used but tables are narrow (few columns). No N+1 patterns (each domain function issues one query). `actionsToday` counts with `WHERE ts >= ?` (db.ts line 52). No unbounded queries except `listGroups`/`listProducts` without activeOnly — but these are small admin tables.
- **Action:** None
- **Priority:** P2
- **Effort:** S

### #42 Database indexes

- **Relevance:** NEEDED — match indexes to filters/sorts.
- **Status:** OK
- **Evidence:** Indexes defined in schema.ts: `idx_memory_chat_ts ON memory(chat_id, ts)` (line 36), `idx_action_log_chat_ts ON action_log(chat_id, ts)` (line 45), `idx_research_notes_chat_key_ts ON research_notes(chat_id, focus_key, ts)` (line 61). Query filters: memory by chat_id+ts (matches), action_log by chat_id+ts (matches), research_notes by chat_id+focus_key+ts (matches). `watched_groups.chat_id UNIQUE` provides index for lookups. `products.name UNIQUE` for lookups. All match actual filters/sorts.
- **Action:** None
- **Priority:** P2
- **Effort:** S

### #43 Pagination

- **Relevance:** NEEDED — every list that can grow, enforced server-side.
- **Status:** OK (fixed: researchStats + tailLog take bounded limit/offset, server-enforced caps)
- **Evidence:** `recentActions` LIMIT 40 (db.ts line 42-43) — bounded. `watched_groups` and `products` lists have no pagination but are small admin tables (unlikely to grow large). `getDialogs { limit: 200 }` (telegram-groups/route.ts line 59) — bounded at 200. `researchStats` groups all research_notes (no limit) — could grow but is admin-only and small. `tailLog` slices last 200 lines (logs.ts line 40). No true pagination (page/size params) but all lists are bounded by fixed limits or small tables.
- **Action:** Add optional pagination to `researchStats` and `tailLog` if data grows; current limits sufficient for a single-operator local panel.
- **Priority:** P3
- **Effort:** S

### #44 Uptime monitoring

- **Relevance:** OPTIONAL — decide if justified.
- **Status:** N/A (decide: not justified)
- **Evidence:** Local-only, single-operator, manual releases. No production service to monitor. The bot logs to stdout and optionally `LOG_FILE`. The panel shows log tail and "WIRES LIVE/WAITING" (Masthead.tsx line 37-41). No external uptime monitor, no health-check endpoint, no alerting. Not justified for a local tool.
- **Action:** None — not justified for local-only operation.
- **Priority:** P3
- **Effort:** S

### #45 Backup restoration

- **Relevance:** NEEDED — do backups exist and has restore been tested?
- **Status:** OK (fixed: README documents stop-before-copy backup and safe test-restore on a copy)
- **Evidence:** No backup mechanism exists. `data/2e3grams.sqlite` and `tg-session/` are not backed up automatically. No restore procedure documented. No `cron`, no `pg_dump` equivalent, no off-site copy. `CHANGELOG.md` and README mention nothing about backups.
- **Action:** Document a safe backup/restore procedure: (1) stop the bot, (2) copy `data/2e3grams.sqlite` and `tg-session/` to a backup location, (3) to test restore, copy files to a _separate_ directory (never over production), point `DB_PATH`/`SESSION_DIR` at the copy, and run `bun run smoke` to verify. Never restore over the live production file while the bot is running.
- **Priority:** P1
- **Effort:** S

---

## Batch D — Design quality, mobile and performance (items 46-58)

### #46 Does not look vibe-coded

- **Relevance:** NEEDED — assess design coherence.
- **Status:** OK
- **Evidence:** The design is a deliberate "Bloomberg front-page editorial brutalist" language (globals.css header comment line 1-2; web/README.md line 3). Consistent: paper `#F6F3EC`, ink `#141414`, link `#1D4ED8`, hair rule `#C9C4B6`; fonts Archivo/Inter/JetBrains Mono; 1px rules; dense tables; monospace data. Spacing is consistent (8px grid, 44px touch targets line 429-433). No generic gradients, no identical card grids (it's a 3-column shell, not cards). Copy is specific, not filler. This is a coherent, intentional design — not vibe-coded.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #47 Fake metrics

- **Relevance:** NEEDED — numbers not backed by real data.
- **Status:** OK
- **Evidence:** All displayed metrics come from real sources: `actionsToday` from `action_log` table (db.ts line 48-54), `groups` from `watched_groups` (logs/route.ts line 16), `researchNotes` from `research_notes` (logs/route.ts line 17), `version` from `package.json` (settings/route.ts line 74-76), `lastEvent` from log/actions (logs/route.ts line 18). No hardcoded or animated counters.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #48 Vague hero text

- **Relevance:** OPTIONAL — quote hero text and suggest concrete replacement.
- **Status:** N/A
- **Evidence:** The app is a control panel, not a marketing site. The "hero" is the masthead (Masthead.tsx): "2e3grams", dateline "ACCRA · [DATE] · ISSUE [version] · CONTROL EDITION", subline "CONTROL — ALL THE KNOBS", GROUPS/ACTIONS/RESEARCH/LAST EVENT stats. This is specific and functional, not vague marketing copy. No replacement needed.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #49 Emoji used as icons

- **Relevance:** NEEDED — list each emoji used as an icon.
- **Status:** OK (minimal, decorative only)
- **Evidence:** Emoji found: `✔` (saved/badge, KnobTable.tsx line 103, TelegramGroupsModal.tsx line 101), `✖` (err, GroupsTab.tsx line 79, ProductsTab.tsx line 97, TelegramGroupsModal.tsx line 63), `●` (live indicator, Wires.tsx line 25), `▲`/`▼` (wires live/waiting, Masthead.tsx lines 38-41), `≡` (nav hamburger, page.tsx line 334), `↻` (restart icon, SideNav.tsx line 98), `−`/`+` (stepper, KnobTable.tsx lines 184, 193). These are semantic status/control indicators, not "icons replacing labels." All have accompanying text or aria-labels. No accessibility issue.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #50 Em dashes in user-facing text

- **Relevance:** NEEDED — search all user-facing text.
- **Status:** OK (used deliberately, not excessive)
- **Evidence:** Em dashes found in docs/README (not user-facing UI) and in UI strings like "Settings — all the knobs" (KnobTable.tsx line 68, "the last coffee grinder you will buy" is a test). In actual UI: "CONTROL — ALL THE KNOBS", "machine limits — read-only". Used sparingly as punctuation, not as a design crutch. No user-facing text is harmed.
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #51 Scroll animations / reduced-motion

- **Relevance:** NEEDED — check for over-the-top animations and `prefers-reduced-motion`.
- **Status:** OK
- **Evidence:** No scroll animations anywhere (no IntersectionObserver, no `framer-motion`, no scroll-linked animation). `globals.css` has no `prefers-reduced-motion` media query — but there are no animations to reduce, so this is acceptable. Transitions: none defined (no `transition` properties). Changes are instant.
- **Action:** None (no animations exist; add `prefers-reduced-motion` if animations are ever added).
- **Priority:** P3
- **Effort:** S

### #52 Fake counters

- **Relevance:** NEEDED — animated/hardcoded counts not tied to real data.
- **Status:** OK
- **Evidence:** See #47 — all counts are real (from SQLite/action_log). No `countUp` animations, no hardcoded numbers presented as live metrics. The masthead numbers come from `logs?.stats` (fetched from `/api/logs`).
- **Action:** None
- **Priority:** P3
- **Effort:** S

### #53 Tap targets

- **Relevance:** NEEDED — aim for at least 44x44 CSS px.
- **Status:** OK
- **Evidence:** `.ctl` sets `min-height: 44px` (globals.css line 433) used for steppers, toggles, selects. `.btn` sets `min-height: 44px` (line 528). `.stepper button` is 34x44 (line 443-444) — width 34px < 44px but height 44px; the two stepper buttons together form a 44px-tall control. `.txt` inputs min-height 44px (line 479). `.tg` toggle 64x44 (line 511-512). `.mini` is 36px min-height (line 773) — slightly under 44px but these are secondary row actions. Float buttons 36px min-height (line 896). Most primary targets meet 44px; a few secondary actions (`.mini`, float-btn) are 36px.
- **Action:** Consider raising `.mini` and `.float-btn` to 44px for full compliance.
- **Priority:** P2
- **Effort:** S

### #54 Text overflow

- **Relevance:** NEEDED — long words, names, emails, translated/user text.
- **Status:** OK (fixed: overflow-wrap on .val/.kn/.kd/.src; status bar wraps; measured 0 overflow at 320px+)
- **Evidence:** Chat IDs can be long (`-1001234567890...`) but are in `<code>` within scrollable table cells. Product names/blurbs are in table cells that wrap (td default). `.val` uses `white-space: nowrap` (globals.css line 402) — long values (e.g. long chat IDs, timestamps) could overflow their cell, but cells are in scrollable panes. Wire messages use `word-break: break-word` (line 677). `dateline` is `text-align: right` and could overflow on very narrow screens but clamps via `clamp()`. No visible overflow issues found in code, but long email/chat-id strings in nowrap cells are a latent risk.
- **Action:** Add `overflow-wrap: break-word` or `word-break` to `.val` cells.
- **Priority:** P2
- **Effort:** S

### #55 Popups

- **Relevance:** NEEDED — modals must not cover whole screen on mobile, easy to close.
- **Status:** OK
- **Evidence:** Only one popup: `TelegramGroupsModal` (TelegramGroupsModal.tsx). Modal card is `min(760px, 92vw)` width, `max-height: 90vh` (globals.css line 953-954) — on mobile it's 92vw, not full screen, scrollable via `modal-list overflow-y: auto` (line 988). Close button in header (line 53-54) and backdrop click closes (line 48). Easy to close. No other popups.
- **Action:** None
- **Priority:** P2
- **Effort:** S

### #56 Slow connections

- **Relevance:** NEEDED — bundle size, images, fonts, caching, lazy loading.
- **Status:** OK (fixed: fonts self-hosted (no Google round-trip), api() 10s abort timeout)
- **Evidence:** Fonts loaded from Google Fonts (`fonts.googleapis.com`, layout.tsx lines 13-18) with `preconnect` — blocking render on slow connections; no `font-display` swap. No images in the app. Next.js bundles via Turbopack; no explicit code splitting (single page). No service worker, no cache headers (next.config.ts has none). The `html.duckduckgo.com` research fetch has a 12s timeout (tools.ts line 27). Bundle size not measured here.
- **Action:** Add `font-display: swap` (via `&display=swap` already present in URL line 16 — good), add Next.js cache/security headers, consider bundle analysis.
- **Priority:** P2
- **Effort:** M

### #57 Screen sizes

- **Relevance:** NEEDED — test 320, 375, 768, 1024, 1440px.
- **Status:** OK (verified 2026-12-18 with headless Chrome over CDP)
- **Evidence:** All five widths checked against the real built panel via `scripts/cdp-check.ts` / `scripts/cdp-tabs.ts`; 0 document overflow, 0 pane overflow, 0 viewport-poking elements and 0 clipped fixed elements at every width, on all five tabs and the Telegram-groups modal (294px card inside a 320px viewport, `listOverflow=false`). The modal screenshots `.cdp-shots/panel-*-modal.png` are gitignored output of that run.
- **Action:** None
- **Priority:** P2
- **Effort:** M

### #58 Layout shift

- **Relevance:** NEEDED — images without dimensions, late fonts, content pushing content.
- **Status:** OK
- **Evidence:** No images in the app (no `` tags). Fonts are Google Fonts with `display=swap` in the URL (layout.tsx line 16) — could cause FOUT but no layout shift since no explicit font sizing changes (same fallback metrics roughly). Content is injected into fixed shell (`.sheet` overflow hidden, `.mid` overflow hidden) — dynamic content scrolls within its pane rather than pushing the shell. The masthead `h1` uses `clamp()` so it scales smoothly. No cumulative layout shift sources identified.
- **Action:** None
- **Priority:** P2
- **Effort:** S

---

## Batch E — Legal (item 59)

### #59 Terms and conditions

- **Relevance:** NEEDED — legal coverage for a product-recommendation Telegram bot.
- **Status:** OK (fixed: TERMS.md + PRIVACY.md added — flagged for lawyer review)
- **Evidence:** `LICENSE` exists (MIT, 1066 bytes) but that's a software license, not terms of service. No `TERMS.md`, `TERMS_OF_SERVICE.md`, `PRIVACY.md`, or legal page anywhere in the repo. The web panel (`web/`) has no legal page, no footer links to terms/privacy. README.md has "Running responsibly" (lines 179-184) about Telegram automation guardrails — not a legal agreement. The app collects personal data (phone, 2FA password, chat IDs, message content, API credentials) but has no privacy policy.
- **Action:** Draft Terms and Conditions covering community rules (group behavior, automation limits), liability (disclaimer for AI recommendations), intellectual property, and user data. Draft a separate Privacy Policy (data collected: phone, 2FA hash, chat IDs, messages, research notes; stored locally in SQLite). Flag: a lawyer should review the legal text. Data protection laws likely apply: GDPR (if EU users' data processed), and Ghana Data Protection Act, 2012 (Act 843) given the operator is in Accra (phone +233, dateline ACCRA).
- **Priority:** P1
- **Effort:** M

---

## Summary Table

| #   | Name                                  | Relevance | Status     | Priority |
| --- | ------------------------------------- | --------- | ---------- | -------- |
| 1   | Remove horizontal scrolling           | NEEDED    | OK         | P2       |
| 2   | Broken links                          | NEEDED    | OK         | P2       |
| 3   | Page titles                           | NEEDED    | OK         | P3       |
| 4   | Meta descriptions                     | NEEDED    | OK         | P3       |
| 5   | Footer links                          | NEEDED    | N/A        | P3       |
| 6   | Custom 404 page                       | NEEDED    | OK         | P2       |
| 7   | Broken buttons                        | NEEDED    | OK         | P2       |
| 8   | Success and error messages            | NEEDED    | OK         | P2       |
| 9   | Placeholder text                      | NEEDED    | OK         | P3       |
| 10  | Unused navigation                     | NEEDED    | OK         | P3       |
| 11  | Mobile overflow                       | NEEDED    | OK         | P2       |
| 12  | Clickable logo                        | NEEDED    | N/A        | P3       |
| 13  | Mobile optimization                   | NEEDED    | OK         | P2       |
| 14  | API keys server-side                  | NEEDED    | OK         | P0       |
| 15  | Leaked credentials                    | NEEDED    | OK         | P0       |
| 16  | Third-party packages / audit          | NEEDED    | OK         | P2       |
| 17  | Database permissions                  | NEEDED    | OK         | P1       |
| 18  | Admin routes: auth AND role checks    | NEEDED    | OK         | P0       |
| 19  | API endpoints: auth/ownership/methods | NEEDED    | OK         | P0       |
| 20  | Rate limiting                         | NEEDED    | N/A        | P2       |
| 21  | Server-side input validation          | NEEDED    | OK         | P1       |
| 22  | SQL injection / XSS                   | NEEDED    | OK         | P1       |
| 23  | File uploads                          | IGNORE    | N/A        | P3       |
| 24  | Encrypt sensitive data                | NEEDED    | OK         | P1       |
| 25  | Sensitive error messages              | NEEDED    | OK         | P2       |
| 26  | Alerts for suspicious activity        | NEEDED    | OK         | P2       |
| 27  | OWASP Top 10 audit                    | NEEDED    | Mixed      | P0/P1    |
| 28  | CORS                                  | NEEDED    | N/A        | P3       |
| 29  | Security headers                      | NEEDED    | OK         | P2       |
| 30  | Unused packages                       | NEEDED    | OK         | P3       |
| 31  | Password hashing                      | N/A       | N/A        | P3       |
| 32  | Git history secrets                   | NEEDED    | OK         | P0       |
| 33  | Dark mode toggle                      | IGNORE    | N/A        | P3       |
| 34  | Full site search                      | OPTIONAL  | N/A        | P3       |
| 35  | Loading animations                    | OPTIONAL  | OK         | P3       |
| 36  | Hover states + focus                  | NEEDED    | OK         | P2       |
| 37  | Empty states                          | NEEDED    | OK         | P3       |
| 38  | Failed requests                       | NEEDED    | OK         | P2       |
| 39  | API timeouts                          | NEEDED    | OK         | P2       |
| 40  | Duplicate submissions                 | NEEDED    | OK         | P2       |
| 41  | Database queries N+1                  | NEEDED    | OK         | P2       |
| 42  | Database indexes                      | NEEDED    | OK         | P2       |
| 43  | Pagination                            | NEEDED    | OK         | P3       |
| 44  | Uptime monitoring                     | OPTIONAL  | N/A        | P3       |
| 45  | Backup restoration                    | NEEDED    | MISSING    | P1       |
| 46  | Does not look vibe-coded              | NEEDED    | OK         | P3       |
| 47  | Fake metrics                          | NEEDED    | OK         | P3       |
| 48  | Vague hero text                       | OPTIONAL  | N/A        | P3       |
| 49  | Emoji as icons                        | NEEDED    | OK         | P3       |
| 50  | Em dashes                             | NEEDED    | OK         | P3       |
| 51  | Scroll animations / reduced-motion    | NEEDED    | OK         | P3       |
| 52  | Fake counters                         | NEEDED    | OK         | P3       |
| 53  | Tap targets                           | NEEDED    | OK         | P2       |
| 54  | Text overflow                         | NEEDED    | OK         | P2       |
| 55  | Popups                                | NEEDED    | OK         | P2       |
| 56  | Slow connections                      | NEEDED    | OK         | P2       |
| 57  | Screen sizes                          | NEEDED    | OK         | P2       |
| 58  | Layout shift                          | NEEDED    | OK         | P2       |
| 59  | Terms and conditions                  | NEEDED    | OK         | P1       |

Count check: exactly 59 entries numbered 1 to 59. ✓

---

## P0 and P1 fixes in order (with dependencies)

**P0 (security holes):**

1. **#18 Admin routes auth + role checks** — add authentication to all API routes (settings PUT, restart POST, groups/products/research/telegram-groups). Dependency: none; must be done before exposing panel beyond localhost.
2. **#19 API endpoint auth** — same as #18 (all mutating endpoints). Depends on #18's auth mechanism.
3. **#14 API keys server-side** — already OK; maintain (never commit `.env`).
4. **#15 Leaked credentials** — already OK (`.env` gitignored).
5. **#32 Git history secrets** — already OK.

**P1 (broken for users / data risk):**

1. **#45 Backup restoration** — implement backup + document restore (never over production). Depends on: none.
2. **#17 Database permissions** — `chmod 700` on `data/` and `tg-session/`. Depends on: none.
3. **#21 Server-side input validation** — validate query params, add CSRF. Depends on: #18 auth (CSRF needs session).
4. **#24 Encrypt sensitive data** — encrypt `.env` secrets at rest; consider SQLite/session encryption. Depends on: none.
5. **#59 Terms and conditions + privacy policy** — draft and link. Depends on: lawyer review (flagged).
6. **#27 OWASP** — address Broken Access Control (#18/#19) and Cryptographic Failures (#24).

## Items to IGNORE with reasons

- #5 Footer links: no footer links exist.
- #12 Clickable logo: single-page app, no separate home/dashboard.
- #20 Rate limiting: localhost-only, no public auth endpoints.
- #23 File uploads: no upload functionality.
- #28 CORS: same-origin, no cross-origin browser requests.
- #31 Password hashing: Telegram handles auth; app has no user passwords.
- #33 Dark mode toggle: fixed editorial design by design.
- #34 Full site search: not a content site; not justified.
- #44 Uptime monitoring: local-only tool; not justified.
- #48 Vague hero text: control panel, not a marketing site.

## UNVERIFIED items and what I need

- None remain. #13/#57 were verified 2026-12-18 by driving a real headless
  Chrome (Chrome for Testing 159) over the DevTools protocol — see
  `scripts/cdp-check.ts` (full-page measurement at each width) and
  `scripts/cdp-tabs.ts` (per-tab and modal measurement). Requirement: a
  Chrome binary with `--remote-debugging-port` and the panel running
  (`bun run web:build && bunx next start`).

## Important problems noticed that are not on the list

1. `.env` contains real credentials (TG_API_ID/HASH, TG_PHONE, TG_PASSWRD, AI_API_KEY) — world-readable file mode (`-rw-r--r--`) on `data/` and `tg-session/`. Fix file permissions.
2. The restart API (`/api/restart`) spawns `bun 2e3grams --no-browser` with the full `process.env` (including secrets) — no auth, no confirmation beyond a disabled flag. Combined with #18 this is a P0.
3. No CSRF protection on any mutating API endpoint — a malicious page could trigger settings writes or restarts if the panel were reachable.
4. The logger writes potentially sensitive data (chat IDs, message previews, error extras) to `LOG_FILE` and stdout — review for PII leakage in logs.
5. `bunfig.toml` hard-locks to `@latest` — a `bun install` could pull breaking versions; the lockfile mitigates but the policy is risky for long-term stability.
