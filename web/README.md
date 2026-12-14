# 2e3grams — Control Panel

A local web panel for the 2e3grams Telegram bot, styled as a Bloomberg
front-page (paper ink on cream, dense columns, monospace data wires).
Next.js 16 (app router, Turbopack) + React 19, run with Bun.

The design language was chosen from five concepts in `design-demos/`
(concept "5-front-page"); the full selection history is in
`design-demos/concepts.md` and `design-demos/direction-approved.md`.

## Run

```bash
bun install                # in web/ (once)
bunx next dev -p 3000      # dev — HMR, http://localhost:3000
bunx next build && bunx next start -p 3000   # production
```

Or from the repo root: `bun run web:dev` / `web:build` / `web:start`.

## What it does

| Tab          | Live? | Reads / writes                                                          |
| ------------ | ----- | ----------------------------------------------------------------------- |
| Settings     | boot  | Root `.env` — 21 knobs, grouped, Zod-validated, sensitive values masked |
| Limits       | read  | The 15 hardcoded constants, each with its `src/…:line` source           |
| Groups       | live  | `watched_groups` table — add, pause, persona, delete                    |
| Products     | live  | `products` table — catalog with tags and links                          |
| Research     | live  | `research_notes` per group + wipe                                       |
| Wires (rail) | live  | Log tail from `LOG_FILE` + counted action log, 4 s polling              |

Two liveness models, deliberately different:

- **Settings** are `.env` values — the bot reads them at boot, so saving one
  takes effect on the **next start**. The panel writes through a parser that
  preserves comments and ordering, validates the merged config against the
  bot's own Zod schema (`src/config.ts`) before touching disk, masks
  secrets, and tells you which keys need the restart.
- **Groups / products / research** are SQLite rows — the panel edits the same
  file the bot uses (WAL mode on both sides) and the bot picks changes up on
  its next message. No restart.

## Architecture notes

- **No shared Node/Bun runtime.** The bot runs on Bun (`bun:sqlite`); this
  panel runs on Node (`next dev` under `bunx`). They share zero process
  state — only the files on disk.
- **One schema, two drivers.** `src/db/schema.ts` is the single source of
  truth for migrations. The bot applies it via `bun:sqlite`
  (`src/db/client.ts`); the panel applies it via Node's built-in
  `node:sqlite` (`lib/sqlite.ts`). Both conform to the `SqlDb` interface in
  `src/db/driver.ts`, so the domain modules in `src/db/*` run identically on
  either driver.
- **The panel deliberately does not load the root `.env` into its own
  process** (`Bun` loads from cwd; the panel sits in `web/`). Instead
  `lib/envfile.ts` parses the root file as data.
- **Secrets never render in the clear** — masked on read, never echoed on
  write (a masked submission is skipped, not stored).

## Files

```
app/                  routes + page components (app router)
  api/                /settings /groups /products /research /logs
  page.tsx            the front page, client-side polling
components/           Masthead, SideNav, KnobTable, Wires, Ticker, tabs
lib/
  settings.ts         the knob catalog (21 env keys) + 15 machine constants
  envfile.ts          read/write the root .env, preserving comments
  sqlite.ts           node:sqlite driver over the shared schema
  db.ts               shared handle + repo domain modules (src/db/*)
  logs.ts             tail LOG_FILE + action_log
  client.ts           browser-side api() helper
```

## Local-only, on purpose

No auth, no telemetry, no deploy target — it listens on localhost for the
person running the bot. See the repo README's "Running responsibly".
