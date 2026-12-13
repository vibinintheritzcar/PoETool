# Exile Companion: notes for agents

**Closed on 2026-12-12 (D24).** The owner stopped the project. Don't start new work, refresh data,
re-enable the Data update workflow or Dependabot, or cut overlay releases unless the owner reopens it.

Read this first. Claude and Codex both work in this repo, so keep it current in every PR.

## What this is
A Path of Exile 2 companion for the owner's guild, at https://poe2.ritzcar.dev. One web app with
three tabs that share one character and one AI chat:

- **Loot:** "keep, sell, salvage, or an upgrade for me?" from Ctrl+C item text or a screenshot.
- **Build:** follow a guide's PoB code step by step against your own character.
- **Tonight:** a session plan from current prices and your character.
- **Ask anything:** a chat on every tab that looks things up (wiki, prices, items).

A Windows overlay (Tauri tray app) has two hotkeys: one copies the hovered item and shows the Loot
view at the cursor, the other opens the companion, a narrow window with chat, build, tree and loot
(D14).

This project was restarted on 2026-12-09. The old PoB-in-the-browser toolbox is archived at the
tag `v0-archive` and the branch `archive/poetool-v0`. Don't bring its parts back without the
owner's say-so.

## Rules
- **Ship one part at a time** (docs/decisions.md, D2). The next part starts only once guildmates
  use the current one. Don't build ahead.
- **Simple for players:** no forms. Players type a sentence, paste, or drop a screenshot.
- **Bring your own key:** players connect their own OpenRouter account. The browser calls
  OpenRouter directly. The Worker never sees or stores a key. Don't add a server-side AI key.
- **No accounts, no player data on the server.** Characters and chats stay in the browser.
- **Data sources:** only those in [docs/data-sources.md](docs/data-sources.md).
- **One PR per topic,** each based on `main`. No stacked PRs.
- **Record direction changes** in [docs/decisions.md](docs/decisions.md) after the owner decides,
  not before.

## Layout
| Path | What |
|---|---|
| `src/` | The React app (Vite, TypeScript, plain CSS). The look is recorded in [docs/DESIGN.md](docs/DESIGN.md): read it before changing any UI |
| `src/styles.css` | Every app style: tokens at the top, then shell, panes, and one section per tab. Tooltips are in `src/ui/tooltip.css` |
| `docs/brand/` | The emblem and banner (made with Gemini, the owner's), the README hero, and their sources. The favicons, `public/mark-64.png` (top bar), `public/og.jpg` (link previews) and `overlay/src-tauri/icons/` are cut from them |
| `public/fonts/` | Self-hosted Oswald (shell), Barlow (body) and Cinzel (tooltip names). Icons come from `lucide-react` |
| `docs/roadmap.md` | The agreed order of work after the first guild feedback (D15). Tick items off in the PR that finishes them |
| `docs/PRODUCT.md`, `.impeccable/` | Product context and the design contract for the Impeccable design skill; `docs/design/` holds the owner-approved mockups |
| `src/items/` | `parse.ts` reads Ctrl+C item text; `modTiers.ts` matches a plain Ctrl+C paste's mods to `public/data/mod-tiers.json` for their tier and roll range (nothing when unsure; D17); `markup.ts` the game's `[Keyword\|text]` markup; `baseItem.ts` turns a base type into an item; `samples.ts` test items |
| `src/data/gameData.ts` | Loads `public/data/` on demand; `artUrl()` for pictures |
| `src/ui/` | `ItemTooltip`, `SkillTooltip`, `Markup` (glossary on hover), `PasteItem`, `Gallery` (`#/gallery`, every tooltip kind on one page) |
| `public/data/` | Game data built from RePoE (committed): items, gems (one file each), augments, keywords |
| `tools/data/build-data.mjs` | Rebuilds `public/data/` (`mods.mjs` builds `mod-tiers.json` in it). The `data.yml` workflow runs it every 6 hours in launch week (to 2026-12-18 UTC), then daily, and opens or updates one PR when the data changed; run it by hand (Actions → Data update → Run) on patch day |
| `src/ai/` | `openrouter.ts` (connect with PKCE, key storage, models, chat calls), `tools.ts` (what the AI can look up; each tool can return a card), `agent.ts` (system prompt and tool loop; `askJson` for one-shot JSON answers (Loot verdict, Plan) with no tools, low reasoning and one retry; the chat answers as "Exile Companion Helper" and is told the patch and data dates, baked in by `vite.config.ts`, and to use tools rather than its memory for PoE2 facts, and that the wiki copy can lag the game data, with the newest patch notes (`wikiPatch`, the newest "Version x.y.z" page) readable with `read_wiki` `find`; 8 lookup rounds, then a system-message cutoff, and `stripMeta` drops any "I'll answer now…" opener). `lookup_passive` (`src/tree/lookup.ts`) finds tree nodes in the newest tree and says what the patch before removed or changed, `verdict.ts` (Loot keep/sell/equip). Build advice: one recommendation plus how to follow it here; `find_build` lists maxroll's guides that match (current patch first, with maxroll's complexity and other ratings) and `load_guide` loads the one the chat recommends (D13); `follow_guide` makes a maxroll or pobb.in link or PoB code from the player's latest message their Build-tab guide (models can't copy a PoB code, so it reads the message itself), and for a mobalytics/maxroll/poe.ninja page says where that site keeps its PoB export. The chat shows only cards for gems and items the answer mentions (`relevantCards`) |
| `src/character/store.ts` | The player's character in localStorage, with a React hook |
| `src/data/prices.ts` | poe.ninja prices via the Worker; current league, else last league (labelled). Each answer links to the item's poe.ninja page (`ninjaUrl`: the Worker passes poe.ninja's league `slug` and item `id`; API categories map to page categories in `CATEGORY_PAGE`) |
| `src/items/trade.ts` | Official trade2 search links (links only) |
| `src/ui/` (M1) | `LootPanel`, `Chat` (images, cards, curated model picker), `CharacterCard` (bordered click-to-edit fields; Class and Ascendancy are dropdowns from the newest ascendancy data, `src/character/classes.ts`, the ascendancy list opening once a class is picked), `ConnectCard`, `Cards`, `HelpTip` (`?` hover popovers), `Tour` (9-step first-run spotlight tour in plain words: welcome, follow a build guide, your character, the free AI helper, check an item, the other tabs, Save and sync, the optional Windows app, done; update its steps and the README with every player-facing feature; steps without a target sit in the middle), `ChatDock` (Ask anything as a floating chat: corner button + panel; `openChat()` opens it, and anything sent with `sendToChat` opens it too) |
| `worker/index.ts` | Worker for `/api/*` only: health, art, `/api/ninja/*` (`ninja.ts`), `/api/pobb/<id>` (a pobb.in build's code), `/api/maxroll/planner/<id>`, `/api/maxroll/guide/<slug>` and `/api/maxroll/guides` (`maxroll.ts`: the guide list for the chat's finder, else only the guide a player links or the chat picked), and `POST /api/report` (`report.ts`: a player's bug report becomes a GitHub issue; needs the `GITHUB_TOKEN` secret, see docs/deploy.md). The rest is read-only and edge-cached; prices only for leagues poe.ninja lists. No wiki route: the wiki blocks Workers |
| `src/sync/code.ts` | Device sync links preserve guide progress when the same pobb.in build is opened again. |
| `src/build/` | Build tab logic: `pob.ts` decodes PoB codes and reads stages (trees, skill sets, item sets paired by title), `maxroll.ts` turns a maxroll guide or planner link into a PoB code (D12: act stages from maxroll's allocation order, gems via `public/data/gem-ids.json`; stage levels made to climb, and real alternatives become versions, written as `ecLevel`/`ecVersion` attributes PoB ignores), `pob.ts` also has `guideVersions`/`pickVersion`/`currentStage` (the stage to show within the player's version; use `currentStage`, not `stageForLevel`, wherever the Build tab's stage is meant), `pobItem.ts` PoB item text, `compare.ts` what's left (gems, nearest passives), `store.ts` guide/own build/ticks in localStorage, `load.ts` pobb.in and the tree, `planner.ts` the game's build planner files (`.build` JSON, one per stage; D20) into a PoB code via `public/data/tree-ids.json`, `zip.ts` reads the zip a guide site gives |
| `src/ui/BuildPanel.tsx` | The Build tab. "See it on the tree" puts the stage on the Tree tab as a `Guide` loadout (`GUIDE_SOURCE`) compared with the player's tree, so the highlight is what's left to take. A ticked passive can be unticked, which also takes back the points its tick added (`via` in `ec.build`) |
| `src/ui/GemTip.tsx` | Hover or focus a gem's name (Build tab gems, the character card's skill) to see its `SkillTooltip` |
| `src/ascendancies/data.ts` | Ascendancy tree loader, class grouping and 8-point path planner |
| `src/tree/` | Tree tab logic: `graph.ts` (the main tree as a graph: shortest-path allocate, refund without orphans, points, search, stat totals and compare), `store.ts` (loadouts in localStorage `ec.tree`, pure functions plus a hook), `import.ts` (PoB build → one loadout per stage, with its weapon sets, attribute picks and socketed jewels), `route.ts` (the guide's passive route: order, the guide at any level, next steps; D15a), `routeGoals.ts` (the AI ranks a PoB guide's goals, cached), `describe.ts` (the chat's `passive_tree` text), `art.ts` (loads the icon and frame atlases), `jewels.ts` (reads a socketed jewel, pasted or from PoB, and works out its radius effects: `treeStatLines` gives a loadout's stat lines with them applied, `jewelRadii` the canvas ring; D16) |
| `src/ui/GuideRoute.tsx` | The Tree tab's guide route bar: "Guide at level" slider beside the player's tree, the next 5 steps (numbered rings on the canvas), and "Let the AI order the goals" for PoB guides |
| `src/ui/TreePanel.tsx`, `src/ui/TreeCanvas.tsx` | The Tree tab (`#/tree`, full window width, no character column): an empty loadout follows the character's class and ascendancy until the player picks one there (`followCharacter`, `pickedClass`); toolbar, loadouts, import, compare and totals panes; the canvas renderer (batched paths, game art when zoomed in, pan/zoom/pinch, keyboard). `data-draw-ms` on the canvas is the last frame's draw time |
| `public/data/tree-art/` | The game's passive icons and frames as WebP atlases plus `art.json`, from the WebP sprite sheets in GGG's tree export by `tools/data/build-tree-art.py` (Python 3 and Pillow; `pnpm data` runs it) |
| `src/ui/AscendanciesPanel.tsx` | The Ascendancies tab: all current-patch trees, automatic patch-over-patch reworked/new diffs, 8-point planner |
| `src/sync/backup.ts`, `src/ui/SyncModal.tsx` | **Save and sync** (top bar): a backup file of every `ec.*` entry except the key, connect state and overlay link, a restore that replaces them and reloads, and the phone QR link (`src/sync/code.ts`). Opening it asks the browser to keep the site's data (`navigator.storage.persist`) |
| `src/sync/backup.ts`, `src/ui/SyncModal.tsx` | File restore replaces portable browser data and rolls back failed writes. Device bridge settings stay local. Oversized QR payloads still support link sharing and file backup. |
| `src/report/send.ts`, `src/ui/ReportBug.tsx` | "Report a bug" (top bar and overlay footer): the form, and what the app attaches (tab, browser, recent errors; character and last item only if ticked) |
| `src/tonight/plan.ts` | Tonight: the market summary for the AI, the plan request (JSON) and its parser |
| `src/ui/TonightPanel.tsx` | The Tonight tab: one sentence in, a checklist with prices out |
| `public/data/tree-ids.json` | The game's passive names (`projectiles18`) and ascendancy ids (`Mercenary1`) -> tree numbers and names, newest tree only, from the same export (D20) |
| `public/data/tree.json`, `public/data/ascendancies.json` | Passive tree (names, stats, links, positions, line arcs, class starts) and ascendancy trees + patch diff from GGG's official tree export, github.com/grindinggear/poe2-skilltree-export (`tools/data/build-tree.mjs`, run by `pnpm data`; D10) |
| `src/data/wikiSnapshot.ts` | Search and read the wiki snapshot in the browser; unique item stats |
| `public/data/wiki/` | The wiki snapshot (committed): `index.json` for search, `pages/<n>.json` text shards, `uniques.json` |
| `tools/data/build-wiki.mjs` | Rebuilds the wiki snapshot (`pnpm wiki`), daily by `data.yml` and on patch day. `wikitext.mjs` turns wikitext into plain text; `build-campaign.mjs` (run by `pnpm wiki`) reads the wiki's "List of quest rewards" into `wiki/campaign.json` |
| `src/ui/Overlay.tsx` | `#/overlay`: the compact Loot view the overlay's item window shows; items arrive as `ec-overlay-item` events. Also where players change the hotkeys (`src/overlay/hotkey.ts` names the press) |
| `src/ui/Companion.tsx`, `src/ui/companionRoute.ts` | `#/companion/<tab>`: the overlay's companion window (D14): Ask, Build, Tree and Loot tabs in a narrow window. In it, links to `#/loot`, `#/build`, `#/tree` stay in the companion; other tabs open in the browser |
| `src/overlay/app.ts` | Talking to the overlay app from its windows: `useOverlayApp()` (both hotkeys, recording a new one), `invokeOverlay`, `overlayWindow()` (which window the page is in, from `window.__ecWindow`) |
| `src/sync/bridge.ts`, `src/sync/merge.ts` | The loopback bridge client: character, league, build, tree loadouts, ascendancy plans and chat, merged per field by last change (`merge.ts`, tested). Never the OpenRouter key |
| `overlay/` | M4 Windows overlay (Tauri 2 tray app, Rust): item hotkey (keys or a mouse button) → Ctrl+C in game → shows `#/overlay` (`src-tauri/src/clip.rs` saves every clipboard format first and puts them back unless the clipboard sequence number moved on; its two real-clipboard tests are `#[ignore]`: `cargo test -- --ignored clipboard`, one at a time via `REAL_CLIPBOARD`); companion hotkey → shows/hides the `#/companion` window; screenshot hotkey (0.4, D18) → a picture of the game's screen in the companion chat's box (`src-tauri/src/shot.rs`, `ec-overlay-shot`); level-ups from the game's `Client.txt` (0.5, D19: `src-tauri/src/levels.rs`, `ec-overlay-level`) → the card's level and the nudge (`src/tree/levelNudge.ts`, `src/ui/LevelNudge.tsx`); updates itself from 0.6 (D21: `latest.json` on the release, signed with the repo secret `TAURI_SIGNING_PRIVATE_KEY`; `src/ui/OverlayUpdate.tsx`); passives, respecs and the area from the same log tick the guide (the log records the ticks it added itself, `game.added` in `ec.build`; only those come off on a respec or when the card switches character, never a tick the player made by hand), keep an "In game" Tree loadout and fill "Where" (D22: `src/build/gameProgress.ts`, `src/ui/gameProgress.ts`). See `overlay/README.md` |
| `tests/` | `node --test` unit tests, written in TypeScript |
| `wrangler.jsonc` | Cloudflare config: Worker `poetool`, domain poe2.ritzcar.dev |
| `public/_headers` | Security headers for the app's files: a Content-Security-Policy that lets the page talk only to itself, OpenRouter and the overlay bridge. Add any new outside host the browser must reach here, or it will be blocked |
| `tools/deploy/` | Pinned wrangler for CI. PR previews use the base branch's copy |
| `.github/workflows/` | `ci.yml` (tests, build, PR preview), `deploy.yml` (main → live), `overlay.yml` (overlay installer; tag `overlay-v*` → GitHub release), `data.yml` (`pnpm data` every 6 hours until 2026-12-18 UTC, then daily; `pnpm wiki` daily; one pull request, updated while open, if anything changed beyond build dates; `tools/data/changes.mjs` decides; schedule in docs/deploy.md) |

## Commands
```
pnpm install
pnpm dev          # app at http://localhost:5173
pnpm test
pnpm build        # typecheck + build into dist/
pnpm worker:dev   # build, then run the Worker and app together with wrangler (needed for pictures)
pnpm data         # rebuild public/data/ from RePoE, and the passive tree and its art from GGG's tree export (art needs Python 3 with Pillow)
pnpm wiki         # rebuild the wiki snapshot (5–8 minutes, polite)
cd overlay && npm install && npm run dev   # the Windows overlay (needs Rust); see overlay/README.md
```

## Status
- Build is the first tab and the page the site opens on (D23, 2026-12-12, the owner's call): `DEFAULT_TAB` in `src/tabs.ts`; `#/loot` still opens Loot, and the overlay's item beam still switches to Loot.
- Tree tab (D9, 2026-12-10, the owner's call): the whole passive tree on a canvas with the game's icons and frames, search, click-to-allocate along the shortest path, refunds that never orphan nodes, points from level + quests, the class's ascendancy in the middle, named loadouts (`ec.tree`) with PoB/pobb.in/Build-tab import, and a compare view (only in A / only in B / both, stat differences). The chat reads it with `passive_tree`. Draws in under 5 ms a frame at every zoom (measured in Chrome, 1715×920 canvas). Zoomed out (whenever the whole tree fits a 4096 px picture), the lines, passives and rings are drawn once into a cached canvas and each frame only moves or briefly scales it (0.1–0.4 ms a frame at 2.5× pixel density, was about 10 ms), redrawn when a zoom rests or the tree changes; hover rings, jewel reach, the ascendancy and labels stay live. Weapon set passives (a `Main / Set I / Set II` switch; each set gets as many points as the quest points, the bigger one counts against the level's points as PoB counts it; keystones and sockets stay on the main tree), a Strength/Dexterity/Intelligence pick per Attribute node, and jewels pasted into taken sockets (their mods count in the totals; radius effects count too, D16: "also grant", increased effect, "grant nothing" and transforms, with radius sizes from PoB's constants; Timeless jewels and other radius text it can't read count verbatim with a note, and the radius shows as a faint ring when the socket is hovered or selected). All three come in from PoB imports too. Undo restores the last refund during the Tree visit. A **Campaign bonuses** checklist under the tree (`src/ui/CampaignPane.tsx`, `src/tree/campaign.ts`) lists every permanent campaign reward from the wiki snapshot (points, Spirit, resistances, picks; interludes the wiki marks legacy are folded away); ticking sets the quest points (`campaign` in `ec.tree`). It shows 0.5's campaign until the wiki lists 1.0's. A **Patch** switch shows the newest tree or the one before (`tree.json` / `tree-0_5.json`, with matching `tree-art-0_5/` and `ascendancies-0_5.json`; the choice is `treeVersion` in `ec.tree`, and the chat's `passive_tree` follows it). The weapon set switch is labelled "Points go to: Main tree / Weapon 1 / Weapon 2" with a ? that explains it. Node art shows from a medium zoom (`ART_MIN_PX` 5). The import/export control can back up all loadouts as a local JSON file and import them as copies, including Master at Arms skill choices and their dependent notables. Touch tested only by emulation, not on a real phone.
- Loot tooltips link to the pasted item's base type on PoE2DB when the base can be identified.
- Redesign ("Tooltip First", 2026-12-10): the game's item tooltip is the centrepiece and the verdict is stamped on it. Near-black panes, condensed caps, one gold accent. Built from three owner-approved mockups; see `docs/DESIGN.md`.
- Ascendancies tab (D7, 2026-12-10): interactive browser for all current-patch ascendancy trees with automatic patch-over-patch new/reworked/removed diffs (now 1.0 against 0.5, from GGG's export: D10; the next patch arrives with `pnpm data` once GGG tags its release), 8-point path planning, and the chat's `lookup_ascendancy` tool. Choice nodes: Master at Arms' Lessons in War picks one of three skills, and each skill opens four notables (`variants` and `needs` in ascendancies.json, from the export's `variantEffects` and `unlockConstraint.nodes`). The pick rides in the plan as the skill's id, costs no point, and `AscendancyChoice` shows it on both the Ascendancies and Tree tabs. Main-tree `unlockConstraint.nodes` (e.g. Vial of Tainted Blood) aren't enforced yet: whether they mean any or all of the listed nodes is unconfirmed.
- UX & AI onboarding polish (2026-12-10): top-bar league dropdown (`ec.league`), curated OpenRouter model picker (5 free/limited-free, 16 fast paid, 2 premium labelled `costs more`), quiet UI with `?` hover popovers (`HelpTip`), skippable 4-step guided tour (`Tour`), bordered editable character fields, Recent items in Loot, and the 4th tab renamed from **Tonight** to **Plan** (the tab links to `#/plan`; `#/tonight` still opens it; its id and saved data stay `tonight`).
- M0 Restart: done. The page shows the three parts and what comes first.
- Tooltips and game data: item tooltips (pasted or from a base type) and skill/support gem
  tooltips at any level, with glossary hovers. The Loot tab has a paste box that shows the tooltip.
  The item samples are written from the known format: add real pastes from guildmates to
  `src/items/samples.ts` (and a test) whenever an item reads wrong.
- Mod tiers (D17, 2026-12-11): plain Ctrl+C pastes of magic and rare items show "T2 · 40–49" after
  each explicit mod the data can pin down (`tools/data/mods.mjs` → `mod-tiers.json`, loaded on
  paste; the Loot verdict gets them too). Checked against the game's tiers in real Ctrl+Alt+C pastes
  (`RARE_BELT_ADVANCED`, `RARE_RING_ADVANCED`). Uniques get no ranges: their stats come from the
  wiki snapshot.
- Wiki snapshot: the chat's wiki lookups and unique tooltips read `public/data/wiki/`, a copy the
  `data.yml` workflow refreshes daily with `pnpm wiki`. The live wiki can't be called (bot protection).
- M1 Loot + Ask: built. Connect your own OpenRouter key (default model
  `deepseek/deepseek-v4.1-flash-1017`, changeable in chat settings), character card filled by the
  chat or by hand, Loot verdict + poe.ninja price + trade link for a pasted item, stash screenshots
  sent to the chat, chat with wiki/price/gem/item lookups shown as cards. "Free models only" (`ec.ai.freeOnly`, device-local: never in backups) is enforced at request time: `complete()` calls `checkFreeOnly`, which refuses (`FreeOnlyError`, nothing sent) unless the model is in OpenRouter's current list (at most 5 minutes old) at $0 for prompt and answer; unknown model or no list fails closed.
- Maxroll versions (roadmap item 4, 2026-12-11): a guide with alternative builds (a profile's passive trees for the same level, or sibling endgame profiles) shows a **Version** switch above the stages; the stage follows the level within it (`version` in `ec.build`). The Tree tab's guide route reads only that version (`versionView` in `useGuideBuild`). Most maxroll profiles are steps, not versions: see D12. Checked against all 51 maxroll PoE2 guides; browser-checked with Shield Wall Warbringer and Boneshatter Titan.
- M2 Build: built (D3: started before guild feedback, on the owner's call). Paste a guide's PoB code
  or pobb.in link; the tab picks the stage from the character's level and shows gems still to get,
  the nearest notables/keystones/ascendancy to take, and the guide's gear. Players paste their own
  PoB to compare automatically, or tick things off. Builds from an older patch: passives the newer tree removed are named (`missingPassives` in `src/tree/import.ts`, named from the tree the build was made for), in the Tree import message and as a note on the Build tab, which point to the Patch switch. The chat's `guide_step` tool sees all of it.
  Tested with one real pobb.in build (single stage) and a made-up multi-stage guide: try real
  guides with several stages and fix how stages pair up if they read wrong. 
- M3 Tonight: built (D4, also before guild feedback). The player types how long they have and what
  they want; the AI plans the session from the character, the guide's stage and a poe.ninja summary,
  as a checklist with minutes, things to sell and buy (priced) and a tip. Checked with stubbed AI
  replies only.
- Overlay 0.3 companion (D14, 2026-12-11, after guild feedback that loot-only "feels like a waste"):
  a second hotkey (Ctrl+Shift+E, or the first free spare such as Ctrl+Shift+F when another program
  holds it; the tray menu and a tray click open it too) shows `#/companion`, with chat, Build, Tree
  and Loot. The bridge merges concurrent edits under its lock using per-field timestamps and keeps deletion timestamps; bodies up to 4 MB. A field cleared in one window (league, ascendancy plans, chat) clears in the others. Chat messages carry `id`/`at` and are merged message by message (`mergeChats` in `src/ai/chatStore.ts`; "New chat" saves a hidden `cleared` marker so the clear syncs too). Ascendancy plans have one store, `src/ascendancies/plans.ts`, whose `ec-ascendancies` event keeps an open Ascendancies tab current.
  Each window connects OpenRouter itself (the two overlay windows share one WebView2 profile).
  `EC_BRIDGE_PORT` and a separate `--config` identifier let a dev build run beside an installed
  overlay. Tested with a Notepad stand-in and scripted key presses, not in the real game.
- M4 Overlay: built (D5, before guild feedback too). Tray app with one hotkey the player sets by
  pressing it (keys or a mouse button; Ctrl+Shift+D until changed); shows `#/overlay` from the live
  site next to the cursor. Tested on Windows 11 with a Notepad stand-in titled "Path of Exile 2 …"
  (key hotkey, recording keys and mouse button 4, mouse hotkey), not yet in the real game: check
  Ctrl+Alt+C timing and that the game window title starts with "Path of Exile". The page side
  only works once this is deployed (the overlay loads the live site). Browser tabs talk to the overlay's loopback bridge (`src/sync/bridge.ts`) only after the player links them (Loot tab link, or the tray's "Open the full app", which opens `#link-overlay`): reaching 127.0.0.1 makes Chrome ask for local network access, so it must never happen unasked. The overlay window itself always syncs. **Next: show all of it to
  3–5 guildmates.**
- Between leagues poe.ninja only prices Standard currency, so prices fall back to the last league
  and say "last league". Trade links use the running league, else Standard.

- Market prices are normalized per feed from the primary currency reported by poe.ninja using league currency quotes. Missing conversion rates leave prices unavailable. The HTTP cache controls quote freshness, including in long-running overlay windows.
