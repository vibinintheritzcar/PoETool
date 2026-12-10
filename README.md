# Exile Companion

A **Path of Exile 2** companion built for our guild — price checks, build guides, patch `0.5` ascendancy trees, session planning, and an AI chat that knows your character, all in one place.

**Live app:** [poe2.ritzcar.dev](https://poe2.ritzcar.dev) · **Windows Overlay:** [Releases](https://github.com/vibinintheritzcar/PoETool/releases)

---

## Features

- **Loot** — Hover an item in game and press `Ctrl+C` → `Ctrl+V` (or `Ctrl+Alt+C` for mod tiers), drop a stash screenshot, or use the Windows overlay hotkey. Shows the game-accurate item tooltip with 2D art, live [poe.ninja](https://poe.ninja/poe2) price, official trade search link, and an AI keep/sell/equip verdict for your character.
- **Build** — Paste any Path of Building code or `pobb.in` link. Tracks your current stage's missing gems, nearest passive notables/keystones, and guide gear against your character or your own PoB export.
- **Ascendancies** — Interactive browser for all **22 patch `0.5` ascendancy trees** with automatic `0.4 → 0.5` **New / Reworked / Removed** stat diffs, an 8-point path planner (saved in your browser), and shareable `#/ascendancies/<slug>` links.
- **Plan** — Type how long you have and what you want (*"An hour, I want currency"*). Generates a timed session checklist with priced sell/buy targets from current league prices.
- **Ask anything** — Built-in chat on every tab that looks up prices, the PoE2 wiki snapshot, gems, base/unique items, ascendancy trees, and your build guide.

## Privacy & Bring-Your-Own AI

- **No accounts, no server-side player data.** Your character, build progress, ascendancy plans, chat history, and API key stay in your browser only.
- **Free AI models supported.** Connects directly from your browser to [OpenRouter](https://openrouter.ai) (free models included — no credit card required, plus a curated list of fast pennies-per-week models and 2 clearly labelled premium models). The Cloudflare Worker never sees your key.

## Windows Overlay

An optional Windows tray app (Tauri 2) that opens the live site's compact `#/overlay` view next to your cursor when you press your hotkey (`Ctrl+Shift+D` by default, or any key combo / side mouse button you set inside the window).

1. Download the latest `.exe` installer from [**GitHub Releases**](https://github.com/vibinintheritzcar/PoETool/releases).
2. The installer is unsigned, so Windows SmartScreen will warn once — click **More info → Run anyway**.
3. Because the overlay loads `https://poe2.ritzcar.dev/#/overlay` directly, web updates reach you automatically without reinstalling.

*Clipboard only, one action per keypress (`Ctrl+C` / `Ctrl+Alt+C`), and only while Path of Exile 2 is the active window — no memory reading or input automation.*

## Local Development

```bash
pnpm install
pnpm dev          # web app at http://localhost:5173 (proxies /api to :8787)
pnpm worker:dev   # Cloudflare Worker + app together (needed for /api/art and /api/ninja)
pnpm test         # unit tests (node --test)
pnpm build        # typecheck (app + worker) and production Vite build
pnpm data         # rebuild public/data/ from RePoE and Path of Building PoE2
pnpm wiki         # refresh public/data/wiki/ snapshot from poe2wiki.net
```

See [AGENTS.md](AGENTS.md) for architecture notes, [DESIGN.md](DESIGN.md) for the UI design system, [docs/decisions.md](docs/decisions.md) for product decisions, and [docs/data-sources.md](docs/data-sources.md) for data & art provenance.

## Credits & Legal

- Prices from [poe.ninja](https://poe.ninja/poe2)
- Game data and 2D art from [RePoE PoE2](https://repoe-fork.github.io/poe2/)
- Passive & ascendancy trees from [PathOfBuilding-PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) (MIT)
- Mechanics & unique stats from [PoE2 Wiki](https://www.poe2wiki.net) (CC BY-NC-SA 3.0)

Not affiliated with or endorsed by Grinding Gear Games. Game art © Grinding Gear Games. Code is MIT licensed.
