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

## D10. The passive tree comes from GGG's own export (2026-12-11)

GGG published the 1.0 passive tree as `1.0.0` of github.com/grindinggear/poe2-skilltree-export on
2026-12-11, before 1.0 launched. Path of Building only had it in an open pull request. The owner
chose GGG's export over waiting for PoB.

- `tools/data/build-tree.mjs` reads the newest release's `data.json` (positions and arc centres come
  ready-made) and diffs the ascendancies against the last release of the previous patch (1.0.0
  against 0.5.5). `tools/data/build-tree-art.py` cuts the export's WebP sprite sheets instead of
  PoB's DDS sheets (no more Python 3.14 or zstd).
- The export has no small class start frame, only the big ring round the centre of the tree, so the
  class start ring is that ring drawn at the old size. Ascendancy nodes use the game's generic
  ascendancy frames: the export has no frame per ascendancy.
- 1.0 adds Duelist (Master at Arms, Knight) and Shadow (Assassin, Infiltrator) as playable classes.
- PoB stays the source for PoB codes and pobb.in builds. RePoE (items, gems, uniques) has no 1.0
  export yet, so the game data is still 0.5 until it does.

## D11. Game data updates itself through weekly pull requests (2026-12-10)
The owner asked for new patch data (1.0 and later) to arrive without anyone remembering to run
`pnpm data`. A scheduled workflow rebuilds everything every Monday and opens a pull request when the
data really changed; it never pushes to main. The owner still merges, so a broken export can't
reach players unseen.

**Launch week (2026-12-11, the owner's call):** 1.0's data changes fast, so the game data and tree
now rebuild every 6 hours until 2026-12-18 (UTC), then once a day; the wiki snapshot at most once a
day. The workflow drops back to daily by itself. While a data pull request is open, later runs
update it rather than open another. Still never auto-merged. Schedule in docs/deploy.md.

## D12. Maxroll guides load from a link (2026-12-11)
The guild asked for linked guides (mobalytics, maxroll) to load without hunting for a PoB code. The
owner allowed reading the guide page a player links, and nothing wider.

- **Maxroll works.** Its guide pages embed "planners", and a planner's build is public JSON that
  maxroll's own pages load (`planners.maxroll.gg/profiles/poe2/<id>`). The Worker fetches only the
  planner or guide page the player linked, by id or slug, trims it, and caches it for a day
  (`worker/maxroll.ts`). The app writes it as a PoB code (`src/build/maxroll.ts`), so the Build tab,
  the Tree import and the chat take maxroll links like pobb.in links.
- A campaign profile with act steps becomes one stage per act. Its passives come from maxroll's own
  allocation order, cut where the points run out (level at the next act plus about two quest
  points an act). Gear isn't imported: maxroll stores items as raw stat ids.
- **Versions** (2026-12-11, roadmap item 4). Maxroll's page calls every planner profile a "build
  variant", but most are steps of one build. The owner first asked for Shield Wall Warbringer's
  profiles as versions, from a wrong reading: the guide says to swap to Shield Wall at level 22, so
  they're stages. What the owner wants is the right stage for the level, and a switch where a guide
  really offers alternatives. So: profiles stay stages, and their levels climb ("Level 1-22" ends at
  22, a stage that reads lower catches up, only below maps level). A Version switch on the Build tab
  is for real alternatives: a profile's passive trees for the same level (the Worker now keeps every
  one, not only the active one), or neighbouring profiles with the same gem steps or the same build
  word (Witch Hunter / Gemling Legionnaire, Hybrid Voltaxic / Hybrid Phys). Respecs and swaps are
  never versions. Default: the version the guide's title names, else the first. Checked against
  all 51 maxroll PoE2 guides; 19 get a switch.
- **Mobalytics doesn't.** It answers automated requests with a bot check (Cloudflare "Just a
  moment…"), and we don't get round bot checks. The chat tells players where its PoB button is.
- **poe.ninja builds aren't used.** The owner allowed them for build recommendations, but poe.ninja
  serves its builds data from a "protected" API that isn't meant for other sites, so we left it
  alone.

## D13. The chat finds builds on maxroll (2026-12-11)
For "find me a starter build", the owner chose maxroll (and mobalytics, which isn't possible: see
D12) as the source, so the chat loads a real guide instead of naming a build.

- The Worker reads maxroll's list of PoE2 build guides (`/api/maxroll/guides`, cached 6 hours):
  title, ascendancy, patch, tags such as Leveling or League Starter, and the update date.
- `find_build` matches the player's words against it, puts current-patch guides first and adds each
  guide's 1-5 ratings from its planner (complexity, gearing, clearspeed, bossing, defence).
  `load_guide` makes the one the chat recommends the player's Build-tab guide, with a link to it.
- The chat recommends one guide. For "simple", that means the lowest complexity.

## D14. The overlay becomes a compact "full app in a window" (2026-12-11)
Guildmates who tried overlay 0.2 said a loot-only overlay "feels like a waste". The owner chose on
2026-12-11 to make the tray app a second home for the whole app, not only the item check.

- **Two hotkeys.** The item hotkey stays exactly as it was (Ctrl+C or Ctrl+Alt+C in game, then the
  Loot answer at the cursor). A second one (Ctrl+Shift+E by default, or the first free spare if
  another program holds it) shows and hides the **companion**: `#/companion`, a narrow always-on-top
  window with Ask anything, the Build guide, the passive tree and Loot. Both hotkeys are set by
  pressing them, in either window or from the tray. The companion hotkey sends nothing to the game.
- **Synced, not shared on a server.** The loopback bridge now carries the Build tab, tree loadouts
  and chat (text, no screenshots) besides the character, league and ascendancy plans, so the
  companion and a linked browser tab show the same thing. Each part carries when it last changed
  and the newer one wins; a window joining for the first time keeps its own loadouts too. Browser
  tabs still only reach 127.0.0.1 after the player links them.
- **The key stays put.** The OpenRouter key never goes through the bridge. The overlay's windows
  have their own storage, so players connect once in the companion (OpenRouter's sign-in runs inside
  the window and comes back to it; pasting a key works too).

## D15. The plan after the first guild feedback (2026-12-11)
The owner and Claude agreed the next work item by item: [roadmap.md](roadmap.md). In short: a
passive route with a level slider first (maxroll's order, else exact paths with the AI choosing
which goal comes first), 6-hourly data during the 1.0 launch week, maxroll versions instead of
stages, then a level-up nudge from the game's log, gear per stage, a share link and video
thumbnails. Added the same day: a screenshot hotkey in the overlay (second, after the route), and an
auto-ask at level-ups that change the build's direction (with the nudge). Watching the screen for
good drops is a later trial. Account import, a Discord bot and code signing are out for now.

### D15a. How the passive route works (2026-12-12)
- **Order:** maxroll codes carry `ordered="true"` on PoB's `<Tree>` (PoB ignores it), so the node
  list keeps the author's order. PoB guides get a worked-out order: shortest paths through the
  guide's own passives, one notable, keystone or socket at a time, nearest first. "Let the AI order
  the goals" (a button, never automatic, since it costs) ranks those goals once per guide, cached in
  `ec.route.goals`. Maxroll guides loaded before this change have no flag and get the worked-out order.
- **Points at a level:** level - 1, plus quest points ramping from 0 to 24 by about level 65.
  Ascendancy points: two per trial, at about 22, 35, 55 and 70. Labelled "about".
- **Refunds:** a passive an earlier stage took and the current stage drops is left out from that
  stage on.
- **One guide loadout:** "See it on the tree" and the slider reuse one `Guide · level N` loadout.
- **Next steps:** travel passives fold into the notable they lead to ("Brutal · level 5 · via 5
  passives"); every passive of a step carries the step's number on the canvas.

## D16. Jewel radius effects count in the tree totals (2026-12-11)
On the roadmap (D15). A jewel in a taken socket changes the passives around it, and the Tree tab's
totals, its compare view and the chat's `passive_tree` now count that (`src/tree/jewels.ts`,
`treeStatLines`).

- **Radius sizes** are not in GGG's tree export, RePoE or the wiki. They come from Path of
  Building's PoE2 constants (Small 1000, Medium 1150, Large 1300, Very Large 1500, times the game's
  `PassiveTreeJewelDistanceMultiplier` 1.2), in the export's own units (the same orbit radii), and
  are measured centre to centre. Three numbers in code, not a data feed; the owner approved
  using PoB's values on 2026-12-11.
- **Read from the jewel's text:** its `Radius:` line (Ctrl+C and PoB both have it), `Upgrades Radius
  to …`, else the wiki's size for a known unique (Against the Darkness: Medium).
- **Worked out:** "Small/Notable Passive Skills in Radius also grant …" (once per taken passive of
  that kind), "% increased Effect of Small / Notable / non-Keystone Passive Skills in Radius",
  "… grant nothing", "Grants all bonuses of Unallocated Small Passive Skills in Radius", attribute
  transforms and "Increases and Reductions to … in Radius are transformed to apply to …". Small
  means small passives, not Attribute nodes, as PoB counts it. Weapon set passives in radius are
  changed too; the jewel's own mods count once, on the main tree.
- **Not worked out** (Timeless jewels' conquest, allocation without connection, thresholds such as
  "With at least 40 Strength in Radius"): those lines count verbatim as before, and the totals say
  "<jewel>: its radius effect isn't counted". Baryanic Leylines' bigger radius isn't applied.
- The canvas draws the radius as a faint gold ring while the jewel's socket is hovered or selected.

## D17. Mod tiers on plain Ctrl+C pastes (2026-12-11)
The owner approved adding RePoE's `mods` (left out until now for its 9 MB) so players see tiers
and roll ranges without pressing Ctrl+Alt+C.

- `pnpm data` trims it to `public/data/mod-tiers.json` (about 120 KB, 30 KB gzipped): only
  prefixes and suffixes that can roll on an item, their text with numbers as `#`, the ranges, the
  level and which bases can roll each. It loads only when a magic or rare item without the game's
  tiers is pasted.
- Tiers are counted the game's way: per base, the ladder of one mod type from the highest level
  down, so T1 is the best that base can roll (checked against the game's own tiers in real
  Ctrl+Alt+C pastes).
- A line no mod explains, or that more than one mod could explain (a prefix and a suffix with the
  same text, a line that also belongs to a two-line mod, overlapping ranges), shows nothing. Items
  copied with Ctrl+Alt+C keep the game's tiers. The Loot verdict is told the tiers it found.

## D18. The overlay's screenshot hotkey (2026-12-11)
Roadmap item 2, on the owner's go-ahead. A third hotkey (Ctrl+Shift+S until changed; if another
program holds it, the first free spare) sends a picture of the game to the companion's chat.

- Captured with Windows Graphics Capture (`xcap` with `wgc`), the monitor under the cursor, with
  the overlay's own windows hidden for it. Shrunk to 1600 px on its long side as a JPEG.
- The picture is put in the chat's box, not sent: the player says what they want to know. The
  chat warns when the chosen model can't read pictures.
- It goes from the page to OpenRouter with the player's key. Never to our server, never saved.
- Passive: nothing is sent to the game. An all-black capture isn't sent; the page explains
  Windowed Fullscreen.
- Not built yet: taking pictures on its own at level-ups or good drops (roadmap item 5 decides
  when, once the overlay reads Client.txt).

## D19. Level-ups from the game's log, and the nudge (2026-12-11)
Roadmap item 5, on the owner's go-ahead ("start the level-up nudge"; the owner asked earlier that
it be simple to set up and light on the PC).

- The overlay reads `logs/Client.txt` in the game's folder: only lines added after it starts,
  once a second, and only the game's "is now level" sentence. It finds the file by itself (saved
  path, the running game's folder, Steam's library list, the usual folders) and asks the player
  only when it can't. Nothing leaves the PC.
- The character card follows the level. A level-up of another character only offers to switch
  the card.
- The nudge: the level's new points (one per level; quest points aren't counted, they come from
  quests) and the guide's next steps due by then, from the passive route (D15a). A turning point
  is a new guide stage, an ascendancy trial (the route's estimate of 22, 35, 55, 70) or a keystone.
- Auto-ask is off by default (it spends the player's AI credit). When it's on, only the companion
  window that read the level-up asks, once per character and level. It never shows a window while
  the player plays.
- Not built: a screenshot with the auto-ask, and a nudge without the overlay (the browser alone
  can't read the log).

## D20. Guides from the game's build planner files (2026-12-11)
The owner's go-ahead ("Yes, build it"), after a mobalytics guide came with no PoB code, only files
for the game's build planner (new in 1.0; `Documents\My Games\Path of Exile 2\BuildPlanner`).

- A `.build` file is JSON: the stage's name, author, link, ascendancy (`Mercenary1`), passives by
  the game's own names, skills with supports by gem id, and gear per slot as base plus mod lines.
  Guide sites give one file per stage, often in a zip.
- The Build tab's guide box takes them dropped or picked, the zip as it is. They become a PoB code
  (`src/build/planner.ts`) like a maxroll planner, so the Build and Tree tabs, the route and the
  level-up nudge read them as any guide. Nothing is fetched: the files come from the player.
- Passive names come from GGG's tree export (`tree-ids.json`, built with the tree). Stages are
  ordered by the level in their names. The files list passives about in the order they're taken;
  one listed before the passive leading to it waits for it, and the order is kept unless more than
  a few can't be reached (a file can list a passive nothing leads to). Attribute passives appear
  twice in the files (again at the end): the first counts; which attribute they give isn't in the
  file.
- Checked with a real 6-stage mobalytics guide (Mercenary Tactician, levels 5 to 52): every
  passive found, gems and gear in each stage. Not yet: the chat taking the files.

## D21. The overlay updates itself (2026-12-11)
The owner asked for an update button instead of downloading a new installer each time.

- Tauri's updater plugin. The overlay reads `latest.json` from the newest GitHub release at start
  and every 6 hours, and offers "Update to …" in its windows and tray menu. One click installs it
  and restarts the overlay.
- Updates are signed with a key of our own (minisign, free; not Windows code signing, which we
  still leave out). The overlay refuses an update without that signature. The private key and its
  password are repo secrets; the owner keeps the only readable copy (`%USERPROFILE%\.tauri`).
- The release workflow signs the installer and publishes `latest.json` with it.
- 0.6.0 is the first version with the updater, so players on 0.5 or older install it by hand once.
## D22. Progress from the game's log (2026-12-11)
The owner asked whether the overlay could track progress in the open game, and said to build it.

- The game's log (`logs/Client.txt`, already read for level-ups: D19) also records each passive
  taken by the game's own name, full respecs, and each area entered. The overlay reads those too,
  and the end of what's already in the log when it starts, so passives taken before count.
- The companion page ticks the guide's passives (a respec takes back only the log's ticks, never
  the player's own), keeps an "In game: <name>" loadout on the Tree tab that the guide is compared
  with, and sets the card's "Where" to the act or Maps.
- Only for the card's character: another character's lines change nothing. Passive lines don't
  name the character, so they count for the one whose level-up came last.
- Not in the log, so not tracked: gems, gear, quests, and refunding single passives.
- Reading the log stays passive: nothing is sent to the game or leaves the PC.

## D23. Build is the first tab (2026-12-12)
The owner's call: "the build tab should be the first tab, not the item tab."

- Build comes first in the tab bar and is where the site opens (an empty or unknown address, the
  logo, a device sync link). Loot moves to second. Addresses that name a tab still open it, so old
  `#/loot` links and bookmarks keep working.
- The first-run tour starts on Build: following a guide is step 1, checking an item becomes step 4.
- The overlay's item window and the item beam to a linked tab still go to Loot.

## D24. The project is closed (2026-12-12)
- The owner closed the project: PoE Overlay (poeoverlay.com) already covers what they need.
- Nothing updates on its own any more: the scheduled "Data update" workflow is disabled in
  GitHub's Actions settings and Dependabot's config is removed. The open Dependabot PRs were closed.
- Don't start new work, refresh data or cut releases unless the owner reopens the project.
