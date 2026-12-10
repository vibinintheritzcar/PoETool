# Surface: the Exile Companion app

Routes: `#/` (Loot, Build, Tonight tabs with Ask anything), `#/overlay` (compact window for the tray app, PR #67), `#/gallery` (tooltip check page).
Mode: operate.
References (Gemini, approved by the owner on 2026-12-10): `docs/design/loot.jpg`, `build.jpg`, `overlay.jpg`.

## Direction contract

THESIS: The game's own item tooltip is the centrepiece of every answer, and the verdict is stamped onto it. This replaces the generic dark dashboard (sidebar, blue accent, cards of text) that every PoE site ships.

OWN-WORLD: Near-black ground (#0e0f13) with panels a step lighter, 1px borders and 8px corners. Condensed uppercase display type (Oswald) for the wordmark, tabs, panel headings and the verdict word. Gold (#f5c542) is the one accent: the active tab's underline, primary buttons and the verdict stamp. PoE rarity colours belong to item names only. Tooltips are game-accurate: a framed header and a black body, with mods in magic blue.

STORY: The player pastes or hotkeys an item and sees the item exactly as the game shows it. The stamp gives the answer at a glance (SELL · 4 EX), and the panel beside it gives the reason, the comparison and the trade link.

FIRST VIEWPORT: The top bar holds the wordmark with a POE 2 badge, LOOT BUILD TONIGHT in the centre, and the league status on the right. Three columns sit below: inspected item (the tooltip with its stamp), verdict (a large gold word and price, four stat tiles, Search trade as the primary action), and character plus Ask anything.

FORM: Tooltip First, a grounded candidate from the safer re-roll (the user chose it from three; no assignment); seed:1da61d9d590a065b.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
