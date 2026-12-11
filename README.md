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
| **Loot** | Paste any item (`Ctrl+C` → `Ctrl+V`, or `Ctrl+Alt+C` for mod tiers), drop a stash screenshot, or press your overlay hotkey in game. Shows the game-accurate tooltip + 2D art, live [poe.ninja](https://poe.ninja/poe2) price & 7-day trend, official trade search link, recent item history, and an AI keep/sell/equip verdict tailored to your character. |
| **Build** | Paste any Path of Building code or `pobb.in` link. Tracks your current stage's missing gems, nearest passive notables & keystones, and guide gear against your character (or your own PoB export). |
| **Tree** | The whole passive tree with the game's art: search, click to allocate along the shortest path, refunds that never orphan nodes, weapon set points, named loadouts imported from PoB, and a compare view. Switch between the 1.0 and 0.5 trees. |
| **Ascendancies** | Interactive browser for every **PoE2 ascendancy tree** with automatic patch-over-patch **New / Reworked / Removed** diffs (comparing `0.5 → 1.0`), a persisted 8-point shortest-path planner, and shareable `#/ascendancies/<slug>` links. |
| **Plan** | Type how long you have and what you want (*"An hour, I want currency"*). Generates a timed session checklist with priced sell/buy targets from current league prices. |
| **Ask anything** | Always-on chat panel that looks up live poe.ninja prices, the PoE2 wiki snapshot, gems, base/unique items, ascendancy reworks, and your active build guide. |

---

## Feature Showcase

The screenshots use one example character, a level 34 Deadeye. The AI answers in them are real answers from a free OpenRouter model.

### Ask anything
A chat on every tab. It looks up prices, the wiki, gems and items, and shows them as cards. It also knows your character and your build guide.

<p align="center">
  <img src="docs/screenshots/chat.png" alt="Exile Companion — Ask anything chat answering where to get Spirit and what a Divine Orb is worth, with a price card and wiki link, over the Build tab" width="900" />
</p>

### Build guide tracker
Paste a guide's PoB code or a pobb.in link. The tab shows the next passives to take, the gems you still need and the guide's gear, for the stage that fits your level.

<p align="center">
  <img src="docs/screenshots/build.png" alt="Exile Companion — Build tab following a Deadeye Ice Shot guide: next notables, gems still to get, and the guide's bow" width="900" />
</p>

### Passive tree
The 1.0 tree with the game's own icons. Plan loadouts, give points to each weapon set, and compare two loadouts.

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
New players get a short tour that walks through checking an item, filling in a character, the free AI helper and the other tabs.

<p align="center">
  <img src="docs/screenshots/tour.png" alt="Exile Companion — the first-run tour's step 1, Check any item, pointing at the paste box" width="900" />
</p>

### Windows Desktop Overlay
An optional, lightweight **Tauri 2 tray app** that opens a compact Tooltip-First window right beside your cursor in Path of Exile 2 when you press your hotkey (`Ctrl+Shift+D` by default, or any key combo / side mouse button you bind inside the window).

<p align="center">
  <img src="docs/screenshots/overlay.png" alt="Exile Companion — Compact Windows Overlay showing Exalted Orb tooltip, live price, Search trade, and Full app buttons" width="380" />
</p>

---

## Web App vs. Desktop Companion

The **web app** at [poe2.ritzcar.dev](https://poe2.ritzcar.dev) works with **zero installation** on Windows, macOS, Linux, phones, and tablets. The **Windows desktop companion** is purely an optional native helper for in-game hotkeys — because web browsers are sandboxed and cannot listen for global hotkeys or draw over a running game.

| Capability | Web App (`poe2.ritzcar.dev`) | Windows Overlay (`overlay/`) |
|---|---|---|
| Loot tooltips, poe.ninja prices, trade links & AI verdicts | Yes (`Ctrl+C` → `Ctrl+V` or screenshot) | Yes (1-press hotkey in game) |
| Build guide tracker, Ascendancies browser, Session Plan & Chat | Yes | Opens in browser via **Full app** |
| Global hotkey / side mouse button while PoE2 is focused | No (browser sandbox) | Yes (clipboard only, 1 action/keypress) |
| Always-on-top popup next to your cursor (no alt-tab) | No | Yes (`Esc` or click back into game hides it) |
| Phone / tablet support | Yes | Windows 10 / 11 only |

### How They Work Together & Stay in Sync
1. **Always up to date — no reinstall needed:** The Windows overlay doesn't bundle a stale copy of the UI. Its window loads **`https://poe2.ritzcar.dev/#/overlay`** directly, so every web update, tooltip improvement, and patch-day data refresh appears inside the overlay automatically.
2. **Automatic PC sync (Overlay ↔ Browser):** The desktop app runs a tiny loopback-only bridge on `127.0.0.1` (locked to `poe2.ritzcar.dev`, never touching the internet). When running, it automatically keeps your **character, league, `pobb.in` guide, and ascendancy plans** synced between the overlay and your browser — and **beams hotkeyed in-game items straight to your second-monitor browser tab** without `Ctrl+V`. A browser tab joins in once you link it: click **Send its items to this tab** on the Loot tab, or open the site from the tray menu's **Open the full app**. Chrome asks once to allow access to devices on your network.
3. **One-scan Mobile sync (PC → Phone / Tablet):** Click the phone icon in the top bar to generate a **QR code** encoding your character, league, `pobb.in` guide, and ascendancy plans right in the URL hash (`#sync=...`). Scan with your phone camera to carry your setup over with zero accounts and zero server storage.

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
3. Hover any item in Path of Exile 2 and press **`Ctrl+Shift+D`** (or click **Change** in the bottom-right of the overlay to bind any key combo or side mouse button).

---

## Privacy & GGG Compliance

- **No accounts, no server-side player data.** Characters, build ticks, ascendancy plans, chat history, and OpenRouter keys stay strictly in your browser / local device storage.
- **Direct browser-to-OpenRouter calls.** The Cloudflare Worker proxies only read-only public game data (`/api/art/*`, `/api/ninja/*`, `/api/pobb/*`) and never sees your API key.
- **GGG third-party tool safe.** The Windows overlay never reads game memory or automates gameplay — it sends a single `Ctrl+C` (or `Ctrl+Alt+C`) per keypress while Path of Exile 2 is focused, reads the item text, and restores your previous clipboard.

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
- **Passive & ascendancy trees:** [PathOfBuilding-PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) (MIT)
- **Mechanics & unique stats:** [PoE2 Wiki](https://www.poe2wiki.net) (CC BY-NC-SA 3.0)

*Not affiliated with or endorsed by Grinding Gear Games. Game art © Grinding Gear Games. Source code is MIT licensed.*
