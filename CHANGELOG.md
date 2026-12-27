# Changelog

## [0.7.7] - 2026-12-27

### Changed

- Debug logs now show Thinking process.
## [Unreleased]

### Added

- The model's chain of thought (DeepSeek-R1, OpenAI o-series, …) is mirrored
  into the `debug` log under `model thinking` — one line per model call,
  only when reasoning is actually emitted — so the operator can replay the
  decision trail with `LOG_LEVEL=debug`.

### Changed

- The engagement plan (rationale, draft reply, product pick, research focus)
  and every thinking-loop step (queries, reads, findings, gated stops) are
  logged at `debug` alongside their `info` outcomes.

## [0.7.6] - 2026-12-25

### Changed

- Switching from .env to cordis.yml
## [0.7.5] - 2026-12-24

### Fixed

- Middleware was deprecated. So we a using the proxy file now.
## [0.7.3] - 2026-12-23

### Fixed

- fixed some build issues.
## [0.7.2] - 2026-12-23

### Fixed

- `start:all` no longer dies with `EADDRINUSE: address already in use :::3000` when
  the control panel is already running: it probes :3000 up front, reuses a running
  panel (and an already-healthy proxy, and a bot that owns `.bot.pid`), and fails
  with a clear message when something foreign squats on the port — which also
  makes the panel's Restart button work end-to-end
- opt the panel's dynamic `.env` path resolution out of Turbopack's filesystem
  tracer, so production builds no longer trace the whole project (public folder
  included) into the server output
## [0.7.4] - 2026-12-24

### Changed

- migrate the panel's `middleware.ts` to the renamed `proxy.ts` convention —
  Next.js 16 deprecates the `middleware` file; the proxy keeps the same matcher
  (same login-redirect behavior) and runs on the Node.js runtime the file never
  opted out of
## [0.7.1] - 2026-12-22

### Fixed

- tolerate endpoints that ignore structured output mode
## [0.7.0] - 2026-12-20

### Added

- bundle chatjimmy proxy as the default fast model
## [0.6.34] - 2026-12-20

### Fixed

- Gated and ignoring message whose message_id has already been read.
## [0.6.33] - 2026-12-18

### Changed

- sync audit document with the completed fixes
## [0.6.32] - 2026-12-18

### Fixed

- server-enforced pagination on research stats and log tail
## [0.6.31] - 2026-12-18

### Changed

- verify mobile/screen sizes via CDP, record results in audit
## [0.6.30] - 2026-12-18

### Fixed

- make every pane and table fit at 320px and up
## [0.6.29] - 2026-12-17

### Changed

- apply bun fmt across touched files

## [0.6.28] - 2026-12-17

### Fixed

- self-host fonts and add client fetch timeout

## [0.6.27] - 2026-12-17

### Fixed

- wrap long unbroken strings instead of overflowing cells

## [0.6.26] - 2026-12-17

### Fixed

- disable row buttons while their request is in flight

## [0.6.25] - 2026-12-17

### Fixed

- failed requests show what happened and can be retried

## [0.6.24] - 2026-12-17

### Fixed

- add visible keyboard focus states to all controls

## [0.6.23] - 2026-12-17

### Fixed

- audit log for admin actions + session cookie bug

## [0.6.22] - 2026-12-17

### Fixed

- add security headers to all responses

## [0.6.21] - 2026-12-17

### Fixed

- add error handling to all fire-and-forget row actions

## [0.6.20] - 2026-12-17

### Fixed

- surface errors from buttons and form controls

## [0.6.19] - 2026-12-17

### Fixed

- add custom 404 page

## [0.6.18] - 2026-12-17

### Changed

- add Terms of Service and Privacy Policy (#59)

## [0.6.17] - 2026-12-17

### Changed

- add backup/restore documentation (#45)

## [0.6.16] - 2026-12-17

### Changed

- document at-rest encryption recommendations (#24)

## [0.6.15] - 2026-12-17

### Fixed

- add CSRF protection to mutating API routes

## [0.6.14] - 2026-12-17

### Fixed

- make ADMIN_PASSWORD actually load from .env

## [0.6.13] - 2026-12-17

### Fixed

- add session-based authentication to all control panel API routes

## [0.6.12] - 2026-12-17

### Changed

- The restart button to rebuild then rerun server.

## [0.6.11] - 2026-12-16

### Fixed

- Text in the restart button wasn't showing on mobile phone screen

## [0.6.10] - 2026-12-16

### Changed

- Added a restart button to restart the program at will.

## [0.6.9] - 2026-12-16

### Changed

- Now "bun 2e3grams" can start the program. I will also open the webapp unless --no-browser flag is called.

## [0.6.8] - 2026-12-16

### Fixed

- Fixed the available groups modal. I was displaced before.

## [0.6.7] - 2026-12-15

### Fixed

- placed the "INFO" text under the time in the logs.

## [0.6.6] - 2026-12-15

### Fixed

- Made the webpage a full screen page. So that the header and the footer is seen from every where.

## [0.6.5] - 2026-12-14

### Changed

- build and start with one command.

## [0.6.4] - 2026-12-14

### Fixed

- "copied" when id is clicked now shows under and not beside.

## [0.6.3] - 2026-12-14

### Fixed

- The List available groups modal now only show groups. The scroll is working and clicking on the Id copies it.

## [0.6.2] - 2026-12-14

### Changed

- Removed the precommit formatting shit.

## [0.6.1] - 2026-12-14

### Fixed

- Wired teleproto and the logs

## [0.6.0] - 2026-12-14

### Added

- Added Gui

## [0.5.1] - 2026-12-11

### Fixed

- Gatting the message. And pausing updates listener for 1 min after every message.

## [Unreleased]

### Added

- Listener pause: every incoming message arms a global pause
  (`LISTENER_PAUSE_MS`, default 60s) that drops later arrivals in all groups,
  absorbing Telegram's redelivered updates instead of answering them five
  times. Floored at 20s, capped at 6min, and resumed by the clock alone.
- Message-id dedup gate: the first delivery of a message claims its
  (`chatId`, `messageId`) pair, so any later copy of that message — gap
  recovery, reconnect catch-up, container re-sends, even after the listener
  pause window has closed — is dropped before the pipeline. One message can
  no longer be answered (or written to memory) twice. Claims are in-memory
  and bounded (oldest evicted past 10,000).

## [0.5.0] - 2026-12-10

### Added

- Signature footer now italic lead-in, mono handle, blank-line gap.

## [0.4.0] - 2026-12-10

### Added

- Reply footer as monospace attribution, no '@'.

## [0.3.1] - 2026-12-10

### Fixed

- Fixed the parse issue

## [0.3.0] - 2026-12-09

### Added

- Added an AI attribution footer to every reply.

## [0.2.0] - 2026-12-09

### Added

- Added Thinking ability.

## [0.1.3] - 2026-12-07

### Fixed

- Removed the versioning info from readme.

## [0.1.2] - 2026-12-07

### Changed

- Log selected groups in LOG_LEVEL=info

## [0.1.1] - 2026-12-07

### Fixed

- Added password variable.

## [0.1.0] - 2026-12-07

### Added

- initialize 2e3grams project
