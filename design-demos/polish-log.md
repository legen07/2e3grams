# polish-log · 2e3grams control panel demos

Method note (honest): this runtime has no image-capable model and no playwright.
The polish loop was therefore run as: (a) structural probe injected into a copy
of each page, executed in headless Chromium at 1440×900, reporting real geometry,
overflow state and font-load state; (b) pure-Python PNG decode of the actual
screenshots rendered to luminance ASCII, read as text — layout, column balance
and empty regions verifiable, fine typography not; (c) every text/colour pair
checked numerically against the readability floor. Contrast values quoted below
are computed WCAG ratios.

## Round 1 — all five drafts

Found and fixed:

- **Micro-labels below the 12px floor** in every demo (9–11px mono tags, units,
  timestamps, legend entries). All raised to ≥12px; log/data streams at 12.5px.
- **Body text below 14px**: knob names 13.5→14px, descriptions/captions →13px.
- **Contrast failures** (the big one):
  - 1 Night Watch: `--faint #6B7280` on `#0C0E12` = 3.9:1 → `#8B93A0` (6.1:1);
    clamp note in `--amber-dim` 3.4:1 → `#A58352` (5.4:1).
  - 2 Two Thousand Grams: `--faint #8A8271` on cream = 3.1:1 → `#615A4B` (5.5:1).
  - 3 Spectrum: `--faint #8B94A1` on paper = **2.9:1** → `#5C6571` (5.5:1);
    log-level sky 3.8:1 → 5.3:1; warn 3.0:1 → 4.7:1; note callout 4.2→5.8:1.
  - 4 Native: `--faint #8D9BA8` on white = **2.7:1** → `#5C6875` (5.3:1);
    green "online" text 2.0:1 → `#1F7A3D` (5.1:1), dots keep the bright Telegram green.
  - 5 Front Page: `--faint #7A766C` on paper = 4.0:1 → `#5F5B50` (6.0:1).
- **Ragged right edge** in 3 Spectrum: main `max-width:1080px` left a 145px
  empty strip at 1440 → widened to 1180px; overflow re-checked clean.

Verified after fixes: no horizontal overflow at 1440 in any demo (docScrollW
1440/1425 vs innerWidth 1440), 28–48 web fonts loaded per page, screenshots
re-taken. Structure spot-checked via luminance render: Night Watch nav amber
active-bar/readability OK; Two Thousand Grams rack fits viewport, knob grid and
print strip intact; Spectrum cards fill the column; Native bubbles render left/right.

Known / accepted for the demo stage:

- Interactive controls are visual mockups (steppers ~30px tall) — in the real
  Next.js app every hit target becomes ≥44×44px.
- Demos target desktop 1440; responsive breakpoints are a build-time concern.
- Log content is illustrative but formatted exactly as logger.ts emits it.
