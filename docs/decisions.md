# Decisions

Each decision is made by the owner. Record it here after they decide.
The old project's decisions (D1–D44, 4–6 December 2026) are in the archive:
`git show v0-archive:docs/decisions.md`.

## D1. Restart as Exile Companion (2026-12-09)
The old toolbox (PoB compiled to WebAssembly, 15 pages) grew too broad and too complex. It wasn't
what guildmates used, and the owner didn't like how it looked. We archived it (tag `v0-archive`,
branch `archive/poetool-v0`) and kept only the domain and Cloudflare hosting.

The new tool is one web app so players don't need several sites. It covers price checks, build
guides, mechanics and farming strategy. There are three tabs, Loot, Build and Tonight, plus an
"Ask anything" chat. All of them share one character and one AI. A Windows overlay comes last.

- **AI:** players bring their own OpenRouter key. The browser calls OpenRouter directly.
- **Character input:** no forms. Players type a sentence, drop a screenshot (vision model), paste
  an item (Ctrl+C) or paste a PoB code. Importing from a PoE account isn't possible because GGG's
  API applications are closed.
- **No in-browser PoB maths.** We read PoB codes, but we don't run PoB's calculations.
- **Stack:** Vite + React + TypeScript and plain CSS; a Cloudflare Worker for a cached, read-only
  data proxy; browser storage; no accounts.

## D2. One part at a time (2026-12-09)
The order is Loot + Ask (M1), then Build (M2), then Tonight (M3), then the overlay (M4). A part
starts only once 3–5 guildmates use the one before it. This stops the project sprawling the way
the last version did.

## D3. Build starts before guild feedback on Loot (2026-12-10)
The owner chose to start Build (M2) without waiting for 3–5 guildmates to use Loot + Ask. D2 still
holds for Tonight: it starts once guildmates use Loot and Build.

- **Passive names come from Path of Building's tree data** (PathOfBuilding-PoE2 on GitHub, MIT),
  trimmed into `public/data/tree.json` by `pnpm data`. RePoE has no passive tree and the wiki
  doesn't map PoB node ids to names.
- **Players can paste their own PoB** to compare with the guide automatically. Without one, they
  tick off gems and passives by hand (ticking a passive counts the points on the way to it).
- **pobb.in links go through the Worker** (`/api/pobb/<id>`): pobb.in sends no CORS headers.

## D4. Tonight starts before guild feedback too (2026-12-10)
The owner chose to start Tonight (M3) right after Build, without waiting for guildmates. All three
tabs are now live; the overlay (M4) is what's left.

- **One sentence in, a checklist out.** The player says how long they have and what they want; the
  AI answers in JSON (steps with minutes, things to sell and buy, a tip). No forms.
- **Grounded in prices:** the prompt carries a short poe.ninja summary (the most valuable liquid
  items per category, and 7-day risers), the character and the guide's current stage. Sell and buy
  names are priced from poe.ninja again before they're shown.
- The plan and its ticks stay in the browser (localStorage `ec.tonight`).

## D5. The overlay is a Tauri tray app around the live site (2026-12-10)
The owner asked to start the overlay (M4) before guild feedback, like D3 and D4.
- **Tauri 2, Windows only.** Tauri 3 is still alpha. Installer is NSIS, per-user, unsigned for now
  (SmartScreen warns once); releases come from tags `overlay-v*`.
- **The window loads poe2.ritzcar.dev/#/overlay,** a compact Loot view, rather than a bundled copy
  of the app: one codebase, and fixes ship without a reinstall. It needs the internet, which the
  prices and AI need anyway.
- **Clipboard only, one action per key press:** Ctrl+C (or Ctrl+Alt+C for mod tiers) sent only
  while the game is the active window, the player's clipboard restored after. No memory reading.
- **One hotkey, set by pressing it** (the owner's call): a key combination or a mouse button
  (middle, mouse 4, mouse 5, optionally with Ctrl/Alt/Shift), recorded after "Change", the way
  most programs do it. Ctrl+Shift+D until changed (Exiled Exchange 2 uses Ctrl+D). The overlay
  window itself listens, so there's no system-wide keyboard hook; a mouse hotkey uses a mouse hook
  that only acts, and swallows the click, while the game is active.
- **The remote page gets four commands only** (hide the window, open a link in the browser, listen
  for and save a new hotkey), allowed for poe2.ritzcar.dev and localhost.
