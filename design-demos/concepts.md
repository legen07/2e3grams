# 2e3grams control panel — design directions

Content model shared by all five demos (same scene, five visual languages):
header/status · left nav with the 7 setting categories · open section
"Rate & timing" (MAX_REPLIES_PER_HOUR/DAY, MIN/MAX_DELAY_MS, COOLDOWN_AFTER_SEND_MS)

- "Listener pause" (LISTENER_PAUSE_MS, clamped 20s–6min) · watched-groups card ·
  live log stream in the real logger.ts format.

Categorization to carry into the real app:
Connection · Intelligence · Reply identity · Rate & timing · Listener pause ·
Web research · System (+ Runtime data: groups/products/research notes via SQLite)

| #   | Name               | Family                  | Palette                                                                      | Type                                                        |
| --- | ------------------ | ----------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1   | Night Watch        | dark ops console        | near-black #0C0E12, hairline, single signal amber #E8A33D                    | Inter Tight + JetBrains Mono                                |
| 2   | Two Thousand Grams | vintage instrument rack | cream #EDE6D6, charcoal, burnt sienna #B64E1F, brass                         | Newsreader + Inter (the one prop direction, earns the name) |
| 3   | Spectrum           | color-coded spec drawer | paper white, one hue per category (sky/violet/pink/amber/blue/emerald/slate) | Inter + JetBrains Mono                                      |
| 4   | Native             | Telegram app shell      | Telegram blues #2AABEE on #EAF1F7, bubbles, rounded cards                    | Inter (round, app-like)                                     |
| 5   | Front Page         | editorial brutalism     | paper #F7F5F0, ink, hyperlink blue, signal red; giant Archivo                | Archivo Expanded + Inter 14px body                          |

Fonts: Google Fonts (verified reachable), with system fallbacks on every stack.
