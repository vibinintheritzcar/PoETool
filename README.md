<div align="center">

<img src="docs/brand/hero.jpg" alt="Exile Companion" width="900" />

# Exile Companion

**A Path of Exile 2 companion built for our guild — price checks, build guides, ascendancy trees with patch diffs, session planning, and an AI chat that knows your character.**

[![Live App](https://img.shields.io/badge/Live_App-poe2.ritzcar.dev-f5c542?style=for-the-badge)](https://poe2.ritzcar.dev)
[![Windows Overlay](https://img.shields.io/badge/Windows_Overlay-Download_Release-1e2027?style=for-the-badge&logo=windows)](https://github.com/vibinintheritzcar/PoETool/releases)
[![PoE2 1.0 Ready](https://img.shields.io/badge/PoE2-1.0_Ready-1e2027?style=for-the-badge)](https://poe2.ritzcar.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-1e2027?style=for-the-badge)](LICENSE)

<br />

<img src="docs/screenshots/loot.png" alt="Exile Companion — Loot tab: an Exalted Orb tooltip stamped Keep, what Keep means, its price, the AI's reasons, the 7-day trend and a trade search button" width="900" />

</div>

---

## What It Does

Exile Companion brings the tabs players usually juggle between maps into one quiet, **Tooltip First** workspace — no accounts, no forms, and no player data stored on any server.

| Tab | What it does |
|---|---|
| **Loot** | Paste any item (`Ctrl+C` → `Ctrl+V`), drop a stash screenshot, or press your overlay hotkey in game. Shows the game-accurate tooltip + 2D art, mod tiers and roll ranges (even on a plain `Ctrl+C`), the [poe.ninja](https://poe.ninja/poe2) price & 7-day trend for the league you picked, an official trade search link, recent items, and an AI keep/sell/equip verdict for your character. |
| **Build** | Load a guide from a Path of Building code, a `pobb.in` link, a **maxroll** guide or planner link, or the game's own **build planner files** (`.build`, or the zip a guide site gives). Shows the stage that fits your level: gems still to get, the next notables & keystones, and the guide's gear. Pick a **Version** when a guide offers alternatives, compare with your own PoB, tick things off, or **See it on the tree**. |
| **Tree** | The whole passive tree with the game's art: search, click to allocate along the shortest path, refunds that never orphan nodes, weapon set points, attribute picks, jewels (radius effects included), a **Campaign bonuses** checklist, the guide's route with a level slider, named loadouts with backups, and a compare view. Switch between the 1.0 and 0.5 trees. |
| **Ascendancies** | Every **PoE2 ascendancy tree** with automatic patch-over-patch **New / Reworked / Removed** diffs (`0.5 → 1.0`), an 8-point planner (Master at Arms' skill choice included), and shareable `#/ascendancies/<slug>` links. |
| **Plan** | Type how long you have and what you want (*"An hour, I want currency"*). Get a timed session checklist with priced sell/buy targets from current league prices. |
| **Ask anything** | A chat on every tab that looks up poe.ninja prices, the PoE2 wiki snapshot, gems, items, passives, ascendancy reworks, your build guide and your tree, and can **find a build on maxroll** for you. |

**Save and sync** (top bar) backs everything up to a file, restores it, or carries your character, league, guide and ascendancy plans to a phone with a QR code. **Report a bug** sends a report straight to this repository's issues, no sign-in needed.

---

## Feature Showcase

The screenshots use one example character, a level 34 Deadeye. The AI answers in them are real answers from a free OpenRouter model.

### Ask anything
A chat on every tab. It looks up prices, the wiki, gems and items, and shows them as cards. It also knows your character and your build guide.

<p align="center">
  <img src="docs/screenshots/chat.png" alt="Exile Companion — Ask anything chat answering where to get Spirit and what a Divine Orb is worth, with a price card and wiki link, over the Build tab" width="900" />
</p>

### Build guide tracker
Paste a guide's PoB code, a pobb.in or maxroll link, or drop the game's build planner files. The tab shows the next passives to take, the gems you still need and the guide's gear, for the stage that fits your level. With the Windows companion running, passives you take in game tick themselves off.

<p align="center">
  <img src="docs/screenshots/build.png" alt="Exile Companion — Build tab following a Deadeye Ice Shot guide: next notables, gems still to get, and the guide's bow" width="900" />
</p>

### Passive tree
The 1.0 tree with the game's own icons. Plan loadouts, give points to each weapon set, socket jewels, tick off campaign bonuses, follow your guide's route level by level, and compare two loadouts.

<p align="center">
  <img src="docs/screenshots/tree.png" alt="Exile Companion — Tree tab showing a Deadeye loadout on the 1.0 passive tree with weapon set paths and a 1.0 / 0.5 patch switch" width="900" />
</p>

### Ascendancies & Automatic Patch Rework Diffs
Filter to newly added or reworked ascendancies, inspect exact before/after stat changes on reworked notables, plan an 8-point path on the radial tree (saved automatically in your browser), and share any tree directly to Discord with the **Link** button.

<p align="center">
  <img src="docs/screenshots/ascendancies.png" alt="Exile Companion — Ascendancies tab: every 1.0 ascendancy, new ones marked, and Deadeye's reworked Gathering Winds with its 0.5 text struck out" width="900" />
</p>

### Session plan
Say how long you'll play and what you want. You get a timed checklist, with things to sell priced from poe.ninja.

<p align="center">
  <img src="docs/screenshots/plan.png" alt="Exile Companion — Plan tab: a two-hour Act 3 checklist with minutes per step, priced sell targets and a tip" width="900" />
</p>

### First-run tour
New players get a short tour: checking an item, filling in a character, the free AI helper, the other tabs, keeping your setup safe with Save and sync, and the optional Windows companion. Replay it any time from the **?** in the top bar.

<p align="center">
  <img src="docs/screenshots/tour.png" alt="Exile Companion — the first-run tour's step 1, Check any item, pointing at the paste box" width="900" />
</p>

### Windows Desktop Companion
An optional, lightweight **Tauri 2 tray app** for Path of Exile 2. Every hotkey can be changed by pressing the one you want (a side mouse button works too):

| Hotkey (default) | What it does |
|---|---|
| `Ctrl+Shift+D` | **Item check:** copies the item under your cursor and shows its tooltip, price and verdict in a small window beside it. |
| `Ctrl+Shift+E` | **Companion window:** the chat, Build, Tree and Loot in one compact window over the game. |
| `Ctrl+Shift+S` | **Screenshot:** puts a picture of the game in the companion chat's box. Nothing is sent until you press Send. |

It also reads the game's own log file (`logs/Client.txt`) to follow your **level**, the **passives** you take and the **area** you're in: the character card, the guide's ticks and an "In game" tree loadout keep up by themselves, and a level-up shows a short nudge with your next guide steps. From 0.6 it **updates itself** in one click (signed updates from this repository's releases).

<p align="center">
  <img src="docs/screenshots/overlay.png" alt="Exile Companion — Compact Windows Overlay showing Exalted Orb tooltip, live price, Search trade, and Full app buttons" width="380" />
</p>

---

## Web App vs. Desktop Companion

The **web app** at [poe2.ritzcar.dev](https://poe2.ritzcar.dev) works with **zero installation** on Windows, macOS, Linux, phones, and tablets. The **Windows desktop companion** is purely an optional native helper for in-game hotkeys — because web browsers are sandboxed and cannot listen for global hotkeys or draw over a running game.

| Capability | Web App (`poe2.ritzcar.dev`) | Windows Overlay (`overlay/`) |
|---|---|---|
| Loot tooltips, poe.ninja prices, trade links & AI verdicts | Yes (`Ctrl+C` → `Ctrl+V` or screenshot) | Yes (1-press hotkey in game) |
| Chat, Build and Tree over the game | Browser window | Yes (companion window, `Ctrl+Shift+E`) |
| Ascendancies browser & Session Plan | Yes | Opens in browser via **Open the full app** |
| Global hotkeys / side mouse button while PoE2 is focused | No (browser sandbox) | Yes (item check, companion, screenshot) |
| Level, passives and area followed from the game's log | No | Yes (reads `Client.txt` on your PC only) |
| Always-on-top popup next to your cursor (no alt-tab) | No | Yes (`Esc` or click back into game hides it) |
| Phone / tablet support | Yes | Windows 10 / 11 only |

### How They Work Together & Stay in Sync
1. **Always up to date — no reinstall needed:** The Windows overlay doesn't bundle a stale copy of the UI. Its window loads **`https://poe2.ritzcar.dev/#/overlay`** directly, so every web update, tooltip improvement, and patch-day data refresh appears inside the overlay automatically.
2. **Automatic PC sync (Overlay ↔ Browser):** The desktop app runs a tiny loopback-only bridge on `127.0.0.1` (locked to `poe2.ritzcar.dev`, never touching the internet). When running, it keeps your **character, league, build guide and ticks, tree loadouts, ascendancy plans and chat** synced between the overlay's windows and your browser, change by change, so edits in two windows at once both survive — and **beams hotkeyed in-game items straight to your second-monitor browser tab** without `Ctrl+V`. A browser tab joins in once you link it: click **Send its items to this tab** on the Loot tab, or open the site from the tray menu's **Open the full app**. Chrome asks once to allow access to devices on your network.
3. **One-scan Mobile sync (PC → Phone / Tablet):** Open **Save and sync** in the top bar for a **QR code** carrying your character, league, `pobb.in` guide and ascendancy plans in the URL hash (`#sync=...`). Scan it with your phone camera: no accounts, no server storage. Opening the same link again keeps your guide progress.
4. **Backups:** **Save and sync** also saves everything (tree loadouts, chat and settings too, never your OpenRouter key) to a file and restores it on any device. A restore replaces the whole setup or nothing.

---

## Getting Started

### 1. Use the Web App (Zero Install)
Open [**poe2.ritzcar.dev**](https://poe2.ritzcar.dev). Prices, item tooltips, Build guides, and all Ascendancies work immediately without signing in.

### 2. Optional: Connect Free AI via OpenRouter
To unlock **Loot verdicts**, **Ask anything**, and **Plan**:
1. Click **Connect with OpenRouter** in the right-hand panel and sign in (Google, GitHub, or email).
2. Leave **Start with a free model ($0)** checked — **no credit card is required** to use the 5 curated free / limited-time free models.
3. Want faster or higher-tier models later? Open the chat gear icon to pick from **16 fast pennies-per-week models** (DeepSeek Flash/Pro, Muse Spark Contributor, GLM Flash, Tencent Hy4, MiniMax, etc.) or **2 clearly labelled premium models**.

### 3. Optional: Install the Windows Overlay
1. Download the latest `.exe` installer from [**GitHub Releases**](https://github.com/vibinintheritzcar/PoETool/releases).
2. Run the per-user installer (no administrator rights needed). Because the installer is currently unsigned, Windows SmartScreen will show a one-time *"Unknown publisher"* warning — click **More info → Run anyway**. *(Every release binary is compiled publicly on GitHub Actions from this repository; see [`.github/workflows/overlay.yml`](.github/workflows/overlay.yml).)*
3. Hover any item in Path of Exile 2 and press **`Ctrl+Shift+D`** (or click **Change** in the bottom-right of the overlay to bind any key combo or side mouse button). Press **`Ctrl+Shift+E`** for the companion window.
4. For screenshots, play in **Windowed Fullscreen**: exclusive fullscreen can capture as a black picture.
5. Already on 0.6 or newer? Updates show as **Update to …** in the companion window and the tray menu.

---

## Privacy & GGG Compliance

- **No accounts, no server-side player data.** Characters, build ticks, ascendancy plans, chat history, and OpenRouter keys stay strictly in your browser / local device storage.
- **Direct browser-to-OpenRouter calls.** The Cloudflare Worker proxies only read-only public data (`/api/art/*`, `/api/ninja/*`, `/api/pobb/*`, `/api/maxroll/*`) plus bug reports you choose to send (`/api/report`), and never sees your API key.
- **GGG third-party tool safe.** The Windows companion never reads game memory, never sends input on its own and never automates gameplay. The item hotkey sends a single `Ctrl+C` (or `Ctrl+Alt+C`) per keypress while Path of Exile 2 is focused, reads the item text, and puts back whatever was on your clipboard before (text, pictures, files), unless you copied something new in the meantime. It reads the game's `Client.txt` log file on your PC (level-ups, passives taken, areas entered) and nothing else of the game's files; none of it leaves your PC except what you send to the AI yourself. Screenshots are taken only when you press their hotkey, and go into the chat box for you to send or discard.

---

## Local Development

```bash
pnpm install
pnpm dev          # web app at http://localhost:5173 (proxies /api to local Worker on :8787)
pnpm worker:dev   # Cloudflare Worker + app together (needed for /api/art and /api/ninja)
pnpm test         # unit tests (node --test)
pnpm build        # typecheck (app + worker) and production Vite build
pnpm data         # rebuild public/data/ from RePoE and GGG's passive tree export
pnpm wiki         # refresh public/data/wiki/ snapshot from poe2wiki.net
```

For the Windows overlay (requires Rust + MSVC + WebView2):
```bash
cd overlay
npm install
cargo test --manifest-path src-tauri/Cargo.toml
npm run dev
```

See [AGENTS.md](AGENTS.md) for architecture notes, [docs/DESIGN.md](docs/DESIGN.md) for the Tooltip First design system, [docs/decisions.md](docs/decisions.md) for product decisions, and [docs/data-sources.md](docs/data-sources.md) for data & art provenance.

---

## Credits & Legal

- **Prices:** [poe.ninja](https://poe.ninja/poe2)
- **Game data & 2D art:** [RePoE PoE2](https://repoe-fork.github.io/poe2/)
- **Passive & ascendancy trees, node art:** [GGG's passive tree export](https://github.com/grindinggear/poe2-skilltree-export) (jewel radius sizes from [PathOfBuilding-PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2), MIT)
- **Build guides:** [maxroll.gg](https://maxroll.gg/poe2/build-guides) (only the guide you link or the chat picks) and [pobb.in](https://pobb.in)
- **Mechanics & unique stats:** [PoE2 Wiki](https://www.poe2wiki.net) (CC BY-NC-SA 3.0)

*Not affiliated with or endorsed by Grinding Gear Games. Game art © Grinding Gear Games. Source code is MIT licensed.*
