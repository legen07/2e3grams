# 2e3grams

_<strong>two thousand grams</strong>_ · an intelligent Telegram MTProto companion · by Joe Legen

2e3grams listens to the groups you choose, participates in them like a genuinely
helpful member, and quietly recommends your products when the conversation makes
it natural — never as a pitch, never on a timer.

## Stack

Everything runs on [Bun](https://bun.com) — the runtime, formatter, type checker,
test runner, and its built-in SQLite. No other tooling is wired in.

| Concern      | Tool                                                  |
| ------------ | ----------------------------------------------------- |
| Runtime      | `bun` (1.4+)                                          |
| Language     | TypeScript, strict                                    |
| MTProto      | [`teleproto`](https://docs.teleproto.dev)             |
| Intelligence | Vercel AI SDK (`ai`) — any OpenAI-compatible endpoint |
| Database     | `bun:sqlite`                                          |
| Format       | `bun fmt`                                             |
| Types        | `bun check`                                           |
| Tests        | `bun test`                                            |

## Prerequisites

1. **Bun 1.4+** — `curl -fsSL https://bun.sh/install | bash`
2. **Telegram API credentials** — create an app at <https://my.telegram.org/apps>,
   keep `api_id` and `api_hash` secret.
3. **An AI endpoint** — anything OpenAI-compatible: OpenAI, DeepSeek, OpenRouter,
   a local vLLM/Ollama shim, …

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

| Script              | Does                                                   |
| ------------------- | ------------------------------------------------------ |
| `bun start`         | Run the service                                        |
| `bun run dev`       | Run with auto-reload on file changes (`--hot`)         |
| `bun run smoke`     | Connect-only credential check                          |
| `bun run manage`    | Manage watched groups & products (SQLite, interactive) |
| `bun run fmt`       | Format the project                                     |
| `bun run fmt:check` | Verify formatting                                      |
| `bun run check`     | Type check (`bun check`)                               |
| `bun test`          | Run the test suite                                     |
| `bun run precommit` | fmt + types + tests, the full gate                     |

## Configuration

All values live in `.env` (Bun loads it automatically). See `.env.example` for
the full list and defaults. Notable knobs:

| Variable                                  | Default      | Meaning                                       |
| ----------------------------------------- | ------------ | --------------------------------------------- |
| `TG_PASSWRD`                              | —            | 2FA password; prompted interactively if unset |
| `SESSION_DIR`                             | `tg-session` | Where the login session is persisted          |
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | —            | The intelligence endpoint and model           |
| `AI_MODEL_FAST`                           | = `AI_MODEL` | Cheaper model for the engage/skip decision    |
| `MAX_REPLIES_PER_HOUR`                    | 4            | Max actions per group per hour                |
| `MAX_REPLIES_PER_DAY`                     | 20           | Max actions per group per day                 |
| `MIN_DELAY_MS` / `MAX_DELAY_MS`           | 5000 / 30000 | Human-like delay window before acting         |
| `COOLDOWN_AFTER_SEND_MS`                  | 120000       | Silence after each action                     |

## How it works

```
incoming message (teleproto NewMessage)
  → filters: watched group? own message? bot? text only?
  → memory: append to the group's history (SQLite)
  → guardrail: hourly/daily caps, per-chat cooldown
  → model: one structured call decides ignore / react / reply, and writes the text
  → human-like delay → reply or react → count the action
```

Key modules: `src/engine/pipeline.ts` (flow), `src/ai/brain.ts` (decision),
`src/engine/guardrail.ts` (limits), `src/db/*` (storage).

## Versioning & changelog — automatic on every commit

Versions are **bumped by the `post-commit` git hook** — no manual edits, no
special commands. Just commit normally:

1. `commit-msg` validates the flag rule and rejects anything that breaks it.
2. `pre-commit` runs `bun fmt --check`, `bun check` and `bun test`.
3. `post-commit` bumps `package.json`, appends a `CHANGELOG.md` entry, and folds
   both back into the same commit with `git commit --amend --no-edit` (hooks are
   off for that inner amend, so nothing double-fires).

Every commit increments at least a patch.

Commit messages **must** start with a flag followed by `:` —

| Flag      | Bump  | Section in changelog |
| --------- | ----- | -------------------- |
| `feat`    | minor | Added                |
| `upgrade` | minor | Upgraded             |
| `fix`     | patch | Fixed                |
| `bug`     | patch | Fixed                |
| `chore`   | patch | Changed              |
| `ci`      | patch | Changed              |

- Breaking change → **major**: append `!` (`feat!: drop legacy sessions`) or add a
  `BREAKING CHANGE: note` footer.
- Scope is allowed: `fix(db): guard duplicate chat ids`.
- Merge commits bump patch.

Examples:

```text
feat: rotate products by group persona
chore: Added commenting to messages
upgrade: bump teleproto to 1.236
```

Caveats, by design:

- Plain `git commit --amend` and interactive-rebase replays are no-ops — the
  hook sees the commit already carries its own entry and stays quiet.
- Amending a commit's _message_ (or rebasing with message edits) adds a fresh
  bump, since the old entry no longer matches.
- Two commits in a row with a byte-identical subject line need distinct wording
  for the second to bump (or `--no-verify`).

Bypassing once: `git commit --no-verify`. Hooks live in `.githooks/` and are
re-installed by `bun install` (`prepare` script) or `bun run hooks:install`.

## Running responsibly

Telegram suspends accounts that automate aggressively. The guardrails exist for
that reason — keep the caps low, let silence be the default, and respect each
group's rules. The recommendations work only when they are genuinely useful to
the person reading them.

## Project status

Private project of Joe Legen. Never deployed automatically — releases are manual.
