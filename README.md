# 2e3grams

_<strong>two thousand grams</strong>_ · an intelligent Telegram MTProto companion · by Joe Legen

2e3grams listens to the groups you choose, participates in them like a genuinely
helpful member, and quietly recommends your products when the conversation makes
it natural — never as a pitch, never on a timer.

## Stack

Everything runs on [Bun](https://bun.com) — the runtime, formatter, type checker,
test runner, and its built-in SQLite. No other tooling is wired in.

| Concern      | Tool                                                   |
| ------------ | ------------------------------------------------------ |
| Runtime      | `bun` (1.4+)                                           |
| Language     | TypeScript, strict                                     |
| MTProto      | [`teleproto`](https://docs.teleproto.dev)              |
| Intelligence | Vercel AI SDK (`ai`) — any OpenAI-compatible endpoint  |
| Web research | keyless — DuckDuckGo HTML search + plain `fetch` reads |
| Database     | `bun:sqlite`                                           |
| Format       | `bun fmt`                                              |
| Types        | `bun check`                                            |
| Tests        | `bun test`                                             |

## Prerequisites

1. **Bun 1.4+** — `curl -fsSL https://bun.sh/install | bash`
2. **Telegram API credentials** — create an app at <https://my.telegram.org/apps>,
   keep `api_id` and `api_hash` secret.
3. **An AI endpoint** — anything OpenAI-compatible: OpenAI, DeepSeek, OpenRouter,
   a local vLLM/Ollama shim, … (the fast model needs nothing extra — it is
   served by the bundled proxy, see [below](#bundled-chatjimmy-proxy))

## Setup

```bash
bun install                    # also installs the git hooks via `prepare`
cp .env.example .env           # then fill in the values

bun run smoke                  # verifies credentials & connectivity, no login
bun run manage                 # add watched groups and products (interactive)
bun start                      # first run asks for phone, code and 2FA password
```

The session is persisted under `tg-session/` (teleproto rejects the name
`session`) — later starts skip the login prompts. If the account has 2FA
enabled, set `TG_PASSWRD` in `.env` so the password doesn't have to be typed
every time; leave it empty to be prompted interactively instead.

### Finding chat ids

Run with `LOG_LEVEL=debug` and watch the log: every incoming message prints its
chat id. Paste those ids into `bun run manage` → Watched groups → Add.

## Scripts

| Script              | Does                                                     |
| ------------------- | -------------------------------------------------------- |
| `bun start`         | Run the service                                          |
| `bun run start:all` | Run bot + panel + proxy together (idempotent)            |
| `bun run dev`       | Run with auto-reload on file changes (`--hot`)           |
| `bun run smoke`     | Connect-only credential check                            |
| `bun run manage`    | Manage watched groups & products (SQLite, interactive)   |
| `bun run proxy`     | Run the bundled chatjimmy OpenAI proxy (`:3001`)         |
| `bun run fmt`       | Format the project                                       |
| `bun run fmt:check` | Verify formatting                                        |
| `bun run check`     | Type check (`bun check`)                                 |
| `bun test`          | Run the test suite                                       |
| `bun run web:dev`   | Start the control panel (Next.js, http://localhost:3000) |
| `bun run web:build` | Production build of the control panel                    |
| `bun run web:start` | Serve the built control panel                            |
| `bun run precommit` | types + tests, the full gate                             |

## Configuration

All values live in `.env` (Bun loads it automatically). See `.env.example` for
the full list and defaults. Notable knobs:

| Variable                                  | Default                    | Meaning                                                                                       |
| ----------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------- |
| `TG_PASSWRD`                              | —                          | 2FA password; prompted interactively if unset                                                 |
| `SESSION_DIR`                             | `tg-session`               | Where the login session is persisted                                                          |
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | —                          | The intelligence endpoint and model                                                           |
| `AI_FAST_BASE_URL`                        | `http://127.0.0.1:3001/v1` | Endpoint for the fast model — the bundled chatjimmy proxy by default                          |
| `AI_FAST_API_KEY`                         | `chatjimmy`                | Bearer token for the fast endpoint; ignored by the proxy unless its `PROXY_API_KEY` is set    |
| `AI_MODEL_FAST`                           | `llama3.1-8B`              | Cheap model for the research loop — served by the proxy above                                 |
| `REPLY_SIGNATURE`                         | `AI response by eli_aibot` | Footer on every reply: italic lead-in + monospace handle, blank line above; empty disables it |
| `MAX_REPLIES_PER_HOUR`                    | 4                          | Max actions per group per hour                                                                |
| `MAX_REPLIES_PER_DAY`                     | 20                         | Max actions per group per day                                                                 |
| `MIN_DELAY_MS` / `MAX_DELAY_MS`           | 5000 / 30000               | Human-like delay window before acting                                                         |
| `COOLDOWN_AFTER_SEND_MS`                  | 120000                     | Silence after each action                                                                     |
| `LISTENER_PAUSE_MS`                       | 60000                      | How long the listener stays paused after any message (floor 20s, ceiling 6min)                |
| `RESEARCH_ENABLED`                        | true                       | Verify stale claims on the web before replying                                                |
| `RESEARCH_MAX_STEPS`                      | 3                          | Loop steps per message (search/read/done)                                                     |
| `RESEARCH_MAX_QUERIES`                    | 3                          | Web searches per message                                                                      |
| `RESEARCH_MAX_READS`                      | 2                          | Pages opened per message                                                                      |
| `RESEARCH_TIMEOUT_MS`                     | 30000                      | Hard deadline for the whole research run                                                      |
| `RESEARCH_NOTE_FRESH_MS`                  | 21600000                   | How long verified facts stay reusable per group                                               |
| `DB_PATH`                                 | `data/2e3grams.sqlite`     | The SQLite file (groups, products, memory, action log, research notes)                        |
| `LOG_LEVEL`                               | `info`                     | Console log verbosity (`debug`, `info`, `warn`, `error`)                                      |
| `LOG_FILE`                                | `data/logs/2e3grams.log`   | Mirror of the console log, appended for the control panel; empty disables it                  |

## How it works

```
incoming message (teleproto NewMessage)
  → pause gate: armed by every message, drops all later arrivals for
    LISTENER_PAUSE_MS (20s floor, 6min ceiling, resumes by the clock alone)
  → dedup gate: the first delivery of a message claims its (chatId, messageId)
    pair; any later copy — after the pause window has closed — is dropped, so a
    message is never answered twice
  → filters: watched group? own message? bot? text only?
  → memory: append to the group's history (SQLite)
  → guardrail: hourly/daily caps, per-chat cooldown
  → plan: one structured call decides ignore / react / reply, and writes the
    text (native JSON where the endpoint supports it; endpoints that ignore
    JSON mode — like the bundled chatjimmy proxy — are retried as plain text
    with the shape spelled out, then parsed tolerantly; see `src/ai/structured.ts`)
  → think (when the plan flags stale claims): search the web → read pages →
    re-search until every claim is verified or the budget runs out → re-plan
    with the verified facts
  → human-like delay → reply (signature footer appended: italic lead-in, mono handle) or react → count the action
```

Key modules: `src/engine/pipeline.ts` (flow), `src/ai/brain.ts` (decision),
`src/engine/guardrail.ts` (limits), `src/engine/dedup.ts` (message-id gate),
`src/engine/pause.ts` (redelivery pause), `src/research/` (web research),
`src/db/*` (storage).

## Thinking & web research

The account's model knowledge goes stale — injuries, results, prices, releases
all change after training. So the planner flags messages that _state claims a
reply would repeat as fact_ and hands them to a bounded research loop before it
writes the reply:

1. **Plan** — the main model decides how to act and, when the message hinges on
   something that could be stale, returns `needsResearch` plus a short `focus`
   list of claims to verify.
2. **Think** — the cheap fast model runs the loop, picking one action per step:
   `search` (DuckDuckGo, keyless), `read` (open a result page), or `done`
   (write a bullet per claim, `unknown` allowed, guessing never). Everything
   found is prepended to the next step's prompt, so it can verify one claim,
   then turn and check "what about the other team".
3. **Re-plan** — the main model replans with the verified notes as ground truth
   and writes the reply from current facts.

Everything stays inside a light budget: 3 loop steps, 3 search queries and 2
page reads per message, with a 30s deadline — and a failed search or a blown
deadline degrades to the old behavior (reply or stay quiet), never a crash.
Verified notes are cached per group for `RESEARCH_NOTE_FRESH_MS`, so a group
still arguing the same dispute an hour later does not re-run the web.

The loop's design is borrowed from
[`jina-ai/node-DeepResearch`](https://github.com/jina-ai/node-DeepResearch) —
its search → read → answer ReAct cycle, the current date baked into the prompt,
query deduping and action-gating — stripped of its paid Jina endpoints, token
trackers and evaluation stack, and re-tooled for group-chat scale. It needs no
API keys: search is DuckDuckGo's HTML endpoint and pages are fetched directly.

## Bundled chatjimmy proxy

The fast model — the one that runs the research loop — is served out of the box
by a vendored fork of
[`sherman-yang/chatjimmy-ai-openai-proxy`](https://github.com/sherman-yang/chatjimmy-ai-openai-proxy),
living in [`chatjimmy-ai-openai-proxy/`](chatjimmy-ai-openai-proxy/). It wraps
chatjimmy.ai's web chat in OpenAI-compatible endpoints
(`POST /v1/chat/completions`, `GET /v1/models`), is dependency-free, and is
started two ways:

- `bun run start:all` brings it up alongside the bot and the panel (it waits
  for `GET /healthz` and warns if the proxy never answers).
- `bun run proxy` runs it on its own — handy when the bot runs under
  `bun start` / `bun run dev`.

It binds to `127.0.0.1:3001` (localhost only, one port above the panel) so the
default `AI_FAST_BASE_URL` works without any configuration; set `PORT` in
`.env` to move it, and `PROXY_API_KEY` to require a bearer token (then mirror
it into `AI_FAST_API_KEY`). The upstream project documents observed behavior —
no observed rate limits, ~6.1k-token context ceiling, no tool calling — in
[`chatjimmy-ai-openai-proxy/README.md`](chatjimmy-ai-openai-proxy/README.md);
its sources are upstream-verbatim apart from this repo's formatter
(line-wrapping only). If the proxy is not running, the bot keeps working:
research calls fail, are caught, and the reply is written un-grounded.

## Control panel (web)

`web/` is a Next.js 16 + React 19 local panel (Bloomberg front-page style —
see `design-demos/` for the concept history). It edits every setting and
constant listed on this page, and shows the live log tail, the counted action
log, and the watched groups, product catalog and research cache.

```bash
cd web && bun install       # once
bun run web:dev             # from repo root → http://localhost:3000
```

The panel runs on Node (via `bunx next`) and talks to the same state as the
bot: it parses the root `.env` directly and opens the same SQLite file, so no
environment variables need to be duplicated. The two processes coexist
unmodified — WAL mode on both sides, and the schema has a single source of
truth in `src/db/schema.ts` (migrated identically by `bun:sqlite` for the bot
and `node:sqlite` for the panel).

Two live modes:

- **Settings** — written to `.env` and applied on the bot's next start; the
  panel names the keys it touched and asks for the restart.
- **Data** — groups, products and the research cache hit SQLite directly and
  apply immediately, no restart needed.

Local-only by design: no auth, no deploy target, port 3000 on localhost.
See `web/README.md` for the tab-by-tab tour and the read-only limits tab.

## Running responsibly

Telegram suspends accounts that automate aggressively. The guardrails exist for
that reason — keep the caps low, let silence be the default, and respect each
group's rules. The recommendations work only when they are genuinely useful to
the person reading them.

## Project status

Private project of Joe Legen. Never deployed automatically — releases are manual.

## Security — data at rest

The SQLite database (`data/2e3grams.sqlite`) and Telegram auth session
(`tg-session/`) contain personal data: phone number, 2FA password, chat IDs,
message content, and the MTProto auth key. They are stored in plaintext on
disk and are now owner-only (`chmod 700` on `data/` and `tg-session/`,
`chmod 600` on their files).

If you need stronger at-rest protection, encrypt at the filesystem level:

- **Linux:** use LUKS/dm-crypt or `fscrypt` on the directory containing the
  repo, so `data/` and `tg-session/` are encrypted at rest.
- **macOS:** enable FileVault.
- **Windows:** enable BitLocker.

Application-layer encryption (e.g. SQLCipher for SQLite, or encrypting `.env`
values before writing) is a larger change that adds key-management complexity
and is not currently implemented. The operator must back up any encryption key
separately — losing it means losing access to the database and session.

Never commit `.env`, `data/`, or `tg-session/` — all are gitignored.

## Backup and restore

There is no automatic backup. To back up:

1. Stop the bot (`Ctrl+C`).
2. Copy `data/2e3grams.sqlite` and the entire `tg-session/` directory to a
   separate backup location (e.g. an external drive or another host).
3. Restart the bot.

To test a restore **without touching production**:

1. Copy `data/2e3grams.sqlite` and `tg-session/` to a separate directory
   (never over the live files).
2. Point `DB_PATH` and `SESSION_DIR` in `.env` at the copies.
3. Run `bun run smoke` to verify the database opens and Telegram session is valid.
4. Once confirmed, keep the test copies separate — never restore over the live
   database while the bot is running.

The panel also edits SQLite directly, so back up before making bulk changes
to watched groups, products, or research notes.
