Last finished item: 57 (all P0/P1/P2 items complete)

P0 complete: #18/#19 auth, #14/#15/#32 OK.
P1 complete: #17, #21, #24, #45, #59.
P2 complete: #6, #7, #8, #26, #29, #36, #38, #40, #54, #56.

#13/#57 mobile + screen sizes — DONE, verified with real headless Chrome over
CDP (scripts/cdp-check.ts, scripts/cdp-tabs.ts). Before: center pane measured
627px inside a 320px viewport (the <=900px pane collapse only covered the
601-900px band; the center-pane selectors .mid > .flex-fill never matched the
real DOM main.mid > .cols > .flex-fill so the pane never scrolled; the
Machine-limits table forced 517px). After: 0 overflow / 0 poking elements /
0 clipped fixed elements at 320/375/768/1024/1440px on all five tabs and the
Telegram-groups modal.

Also fixed while verifying: status bar wrapped at all widths (was clipping at
1676px), .val/.src overflow-wrap, knob-table Default column hidden on phones,
stepper value slot 96->44px at <=600px.

Build passes, type check passes (38 files), all 54 tests pass. Committed on
branch audit-fixes/p0-auth. Remaining: P3 nice-to-haves only (all OK or
IGNORE per audit).
