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

## D6. A new look: "Tooltip First" (2026-12-10)
The owner asked for a full redesign. (D5 is the overlay, in its own PR.) After two rounds of more
unusual directions, the owner asked for something closer to what PoE players already use (poe.ninja,
maxroll, mobalytics) and picked "Tooltip First" from three such directions.

- **The game's tooltip is the hero.** Every item answer shows the item as the game draws it, with the
  verdict stamped on its corner (SELL · 4 EX).
- **Near-black panes, condensed caps, one gold accent.** Rarity colours only on item names.
- The owner made the reference mockups with Gemini from our prompts:
  `docs/design/`. `docs/DESIGN.md` records the system.

## D7. Ascendancies tab (2026-12-10)
Guildmates asked for one place to browse all updated and reworked ascendancy trees for PoE2 (ready for `1.0` launch).
The owner chose to add **Ascendancies** as its own top-level tab rather than tucking it inside Build.

- **Data from PoB (`tools/data/build-tree.mjs`):** alongside `public/data/tree.json`, `pnpm data`
  now writes `public/data/ascendancies.json` with normalized SVG coordinates for every ascendancy
  and an automatic diff against the previous PoB `TreeData` version (`0_4` → `0_5`), marking new
  ascendancies, reworked notables (with previous stats) and removed notables.
- **Interactive 8-point planner + AI tool:** players can click nodes to allocate/prune shortest paths
  up to 8 points, filter to updated ascendancies, and ask the chat via `lookup_ascendancy`.

## D8. Bug reports go to GitHub issues, no sign-in (2026-12-10)
The owner wanted guildmates to report bugs from the web app and the overlay without signing in,
and chose GitHub issues (over a Discord channel) as where reports land.

- **"Report a bug"** in the top bar and the overlay's footer: one box (what went wrong), two
  optional ones (what they were doing, a Discord name), and opt-in ticks for the character and
  the last item checked. The app adds the tab, browser, league, AI model, build commit and the
  last few errors. Never the AI key.
- **The Worker forwards, it doesn't store:** `POST /api/report` posts the issue with a
  fine-grained token kept as a Worker secret (Issues only, this repo only). Same-origin only, a
  honeypot field, and 3 reports a minute per address.
- **Reports are public** (the repo is), so the form says so, and player text is put in code blocks
  so it can't mention people or embed links and images.

## D9. A full passive tree with saved loadouts (2026-12-10)
The owner asked for a full interactive passive tree on 2026-12-10, because players couldn't explore
the tree or keep different loadouts to compare. This was the owner's call, ahead of guild feedback
like D3 to D5, and it overrides "one part at a time" and "don't bring back old parts" for this
feature. The v0 archive's tree was looked at for ideas only; no PoB engine came back.

- **A Tree tab (`#/tree`)** drawn on one canvas from `public/data/tree.json`, which now carries
  node positions, the lines between them (arcs included) and the class starts. The chosen
  ascendancy sits in the empty middle, as in game, from `ascendancies.json`.
- **The game's own art.** The owner asked for the nodes to look as they do in game, so
  `tools/data/build-tree-art.py` reads Path of Building's texture sheets once and commits two WebP
  atlases (icons, frames). A new data source, recorded in `docs/data-sources.md`. Far out, nodes
  are plain dots; the art appears as you zoom in.
- **Allocating works like PoB:** a click takes the shortest path from what you have; a click on a
  taken passive refunds it and anything that only hung on it, so nothing is left cut off. Points
  are level − 1 plus up to 24 quest points.
- **Loadouts stay in the browser** (`ec.tree`): create, rename, duplicate, delete, import from a PoB
  code, a pobb.in link or the Build tab's guide and own build (one loadout per stage), and compare
  two (only in A, only in B, both, and the stats that differ).
- **Weapon set passives, Attribute picks and jewels** (asked for the same day, after the first
  version): points can go to weapon set I or II as in game (each set has as many points as the
  quests gave; keystones and jewel sockets stay on the main tree), each Attribute node gives the
  attribute picked, and a jewel can be pasted into a taken socket. PoB imports bring all three.
  A jewel's radius effects on nearby passives aren't worked out.
- **The chat sees it** through a `passive_tree` tool.
