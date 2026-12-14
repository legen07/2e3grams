# direction-approved · 2e3grams control panel

User choice (verbatim): "I will go with 5-front-page (bloomberg)"

Shown before selection (screenshots): `.huashu-design/1-night-watch.png`,
`2-two-thousand-grams.png`, `3-spectrum.png`, `4-native.png`, `5-front-page.png`
(all at 1440×900, chromium headless).

Selected direction: **5 · Front Page** — editorial brutalism (Bloomberg
Businessweek front-page language): paper #F6F3EC, ink #141414, hyperlink blue
#1D4ED8, signal red #C62828; Archivo black display masthead; 1px rule-line
3-column grid; settings as a dense data table (value + default columns);
log stream as "THE WIRES" rail; ticker strip of live stats.

Build assumptions carried into the Next.js implementation:

- App lives in `web/`, run on Bun (same runtime as the bot) so it can share
  `src/config.ts` (Zod schema) and `src/db/*` (bun:sqlite) directly.
- Env settings are read/write from the UI (validated against the shared schema,
  written back to `.env` preserving comments/order, restart-required flag shown).
- Runtime data (groups, products, research notes) is live via SQLite — no restart.
- Logs: SQLite `action_log` + `research_notes` always; live stdout tail when the
  new optional `LOG_FILE` is enabled (opt-in addition to `src/logger.ts`).
- Local-only tool, no auth (private project, never auto-deployed).
