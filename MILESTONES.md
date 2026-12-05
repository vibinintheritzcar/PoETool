# POETool: Milestone Plan

**The plan of work is [docs/plan-2026-12.md](docs/plan-2026-12.md)** (approved 5 December 2026). This file keeps the
long-range milestones and the launch checklist in [§10](#10-immediate-next-steps). Codex's audit is closed
([docs/audit/](docs/audit/README.md)).

*A friendlier, modern build planner for Path of Exile 2, built on Path of Building PoE2's calculation engine.*

Drafted 2026-12-04 from a 25-question planning session. "POETool" is a working name (see [Open questions](#9-open-questions)).

> **Updated 2026-12-05 after the direction review.** The approved decisions are in
> [docs/decisions.md](docs/decisions.md), and the reasoning is in [docs/vision-review.md](docs/vision-review.md).
> The phases in [§5](#5-roadmap-at-a-glance) replace the original timing. The milestone details in §6 still
> apply, with status notes where the direction changed them. The one-page summary is [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

---

## 1. Vision

**PoB-accurate numbers in an app a newer player can open, understand and act on:** "here's your character, here's the build you want, here's exactly what to upgrade next."

### Principles

1. **Borrow the accuracy, don't reinvent it.** Numbers come from PoB2's own engine and must match it exactly.
2. **Explain, don't just display.** Any number can be opened up to show why it is what it is.
3. **Show only what matters right now.** Progressive disclosure, contextual config, sensible defaults.
4. **A modern tool with PoE accents.** Clean, fast, keyboard-friendly UI. Rarity colours, item frames and icons only where they help recognition.
5. **Patch day is a non-event.** An automated pipeline ships the same day PoB2 does.
6. **No server for user data.** Builds live in the browser. A tiny stateless proxy exists only to reach external APIs.

---

## 2. Decisions

| # | Topic | Decision |
|---|-------|----------|
| 1 | Game | PoE 2 only |
| 2 | Platform | Web first, desktop (Tauri) later |
| 3 | Audience | Newer / casual players |
| 4 | Team | Solo |
| 5 | Calc engine | Reuse PoB2's Lua engine now, rewrite in Rust eventually |
| 6 | Game data | PoB2's exported data |
| 7 | Accuracy | Match PoB2 exactly, verified by automated tests |
| 8 | UI stack | No preference: React + TypeScript chosen (see §4) |
| 9 | First milestone | Polished read-only build viewer |
| 10 | PoB codes | Full import **and** export |
| 11 | Character import | GGG account import in an early milestone |
| 12 | Trade | Find-upgrade searches **and** price checks |
| 13 | Pain points to fix | Dated look and feel overall, clunky item entry, opaque numbers, config overload, tree navigation/search |
| 14 | Visual style | Modern UI with game accents |
| 15 | Layout | Panel workspace + optional guided mode |
| 16 | Newer-player help | Find builds from popular sites, compare side by side with your character, see the biggest gear/gem upgrades; plain-language explanations; upgrade suggestions |
| 17 | Build sources | poe.ninja ladder builds, guide sites (via their PoB links), pasted links |
| 18 | Crafting | Visual item builder now, crafting simulator later |
| 19 | Saving | Browser only (IndexedDB) + file export |
| 20 | Sharing | PoB codes only |
| 21 | In-app build library | Dropped |
| 22 | Time | 20–40 h/week (estimates assume ~30) |
| 23 | First release | Personal use first |
| 24 | Patch speed | Same day as PoB2, fully automated |
| 25 | External APIs | Tiny stateless proxy (Cloudflare Worker) |

**Superseded on 2026-12-05** (see [docs/decisions.md](docs/decisions.md)):

- **11 Character import** is postponed, because GGG isn't accepting new OAuth applications (D11).
- **12 Trade** becomes trade-site links only, with no in-app API calls (D8).
- **17 Build sources:** poe.ninja ladder builds wait for poe.ninja's permission (D8).
- **23 First release:** public, for new players broadly, with guildmates as the first users (D12).
- **25 External APIs:** no proxy until a permitted source needs one (D7).
- **New:** AI advice with the player's own OpenRouter key (D2, D3, D16); hosting at poe2.ritzcar.dev on
  Cloudflare Workers (D6); in-game `.build` export (D9).

## 3. Assumptions (not asked; change if wrong)

- **Desktop-first layout**, still usable at tablet width. Phones get a read-only view later, if ever.
- **Free, no ads.** MIT licensing keeps every option open later.
- **No telemetry by default.** Error reports are opt-in only.
- **English only** at first.

---

## 4. Architecture

```
┌────────────────────────── Browser ───────────────────────────┐
│  React UI: workspace, tree canvas, panels, guided mode       │
│        │  typed commands  ▲  immutable snapshots             │
│        ▼                  │  (Comlink)                       │
│  Engine Web Worker                                           │
│   ├─ Lua 5.2 VM compiled to WebAssembly                      │
│   ├─ PoB2 source + data (virtual FS, versioned bundle)       │
│   └─ Headless host shims (compression, file I/O, stubs)      │
│                                                              │
│  UI catalogue (JSON + sprite atlases, same PoB2 version)     │
│  IndexedDB: builds, items, settings                          │
└───────────────┬──────────────────────────────────────────────┘
                │ external data only, never user builds
                ▼
   openrouter.ai (AI advice, the player's own key, called directly from the browser)
   Stateless proxy (Cloudflare Worker): only when a permitted source needs one (D7)
     ├─ poe.ninja economy prices (P4)   ├─ trade: links out only (D8)
     ├─ GGG account API: blocked (D11)  └─ pobb.in raw build codes, if their terms allow
```

### Key design choices

- **The engine owns build state.** The UI sends commands (allocate node, equip item, set config) and gets back immutable snapshots (stats, breakdowns, tree, items, gems). The PoB XML build is the canonical document, so PoB-code round-trips are exact by construction. The future Rust engine implements this same command/snapshot interface.
- **"What if" evaluation is the core capability.** PoB's calculator can evaluate overrides (add/remove nodes, swap an item or gem) without changing the build. It is exposed as `evaluate(changes) → deltas`, and this one capability powers hover deltas, node-power heatmaps, support-gem ranking, gear-swap ranking in Compare, and ranking of trade results.
- **Two data products per PoB2 release, versioned together:** the *engine bundle* (Lua source + data) and the *UI catalogue* (JSON for tree layout, nodes, bases, mods, gems and uniques, plus WebP sprite atlases) for fast rendering and search. The app never mixes versions.
- **PUC Lua 5.2, patched to LuaJIT semantics, plus `bit`, `lua-utf8` and zlib, compiled with Emscripten.** PoB2 uses `goto` and `\x` escapes, which 5.1 can't parse. The remaining LuaJIT differences (string formatting, `%` in `gsub`, `setfenv`, `coroutine.running`, the hash seed) are patched in our runtime layer, never in PoB's code (decided in M0; see [docs/m0-report.md](docs/m0-report.md)). WebAssembly can't JIT, so it will be slower than desktop PoB (see budgets and risks).

### Tech stack

| Layer | Choice | Why |
|-------|--------|-----|
| UI | React + TypeScript + Vite | Largest ecosystem, easiest to get help |
| Components | Hand-written CSS on design tokens ([DESIGN.md](apps/web/DESIGN.md)), lucide icons *(as built; Radix + Tailwind were the original plan)* | Accessible and fully restyleable |
| Passive tree | PixiJS (WebGL), eval-free mode for the Content-Security-Policy | Thousands of nodes at 60 fps with zoom and pan |
| State | React context (journey) + engine results; Zustand or TanStack Query only if needed | Simple, and keeps the engine the source of truth |
| Engine bridge | Web Worker + a small typed RPC | The UI stays responsive during calcs |
| Lua runtime | PUC Lua 5.2 (patched to LuaJIT semantics) + LuaBitOp-compatible `bit` via Emscripten | Parity with PoB's LuaJIT target; proven identical on the golden suite in M0 |
| AI advice | OpenRouter with the player's own key, called from the browser; free models by default (D2, D3) | No server, no cost to us, works without credit |
| Storage | localStorage now; IndexedDB library + file export/import in P3 (D5) | Browser-only saving |
| Hosting | Cloudflare Workers static assets at poe2.ritzcar.dev; a proxy Worker only when needed (D6, D7) | Free tier, previews, security headers |
| CI / pipeline | GitHub Actions: parity, build, PR previews, deploy with Wrangler | Docker for Emscripten and native LuaJIT |
| Tests | Golden parity suite (native LuaJIT PoB2 vs browser engine) in CI; Vitest and Playwright planned | Exactness first |
| Desktop (later) | Tauri 2 | Reuses the web build, calls APIs directly |
| Engine (later) | Rust → WebAssembly | Speed and ownership |

### Repo layout (pnpm workspace)

```
apps/web/            the React app
packages/engine/     Lua WASM runtime, host shims, TS bridge, command API
packages/catalog/    generated UI data (JSON) + TypeScript types
packages/ui/         design system: tokens and components
workers/proxy/       Cloudflare Worker
tools/pipeline/      PoB2 release sync, data extraction, bundling
tests/golden/        build-code corpus + expected outputs
vendor/pob2/         pinned PoB2 release (MIT; keep its LICENSE)
```

---

## 5. Roadmap at a glance

*Revised 2026-12-05.* The original phase table (Foundations → See it → Improve it → Edit it → Ship it → Extend) was
overtaken by the guild release and the direction review. These are the phases now:

| Phase | When (rough) | Goal | Contents | Milestones |
|-------|--------------|------|----------|------------|
| **P0 · Guild release (v0.1)** | By 10 Dec 2026 | Guildmates can use it before PoE 2 1.0 | Viewer, compare, real differences, AI advice, hosting at poe2.ritzcar.dev | Parts of M3, M5 |
| **P1 · Launch week** | 11–20 Dec | Survive 1.0 | PoB2 1.0 update; feedback fixes; automatic PoB2 version-bump PRs; project docs | M1 (pipeline part) |
| **P2 · v0.2 "Next best step" (MVP)** | Jan 2027 | Answer "what next?" without AI | Upgrade engine (ranked, measured steps; first version done early, D23); diagnostics tiered as confirmed, likely and potential; sandbox; AI over ranked steps; prompt-injection hardening; accessibility audit | M6 (ranking), new |
| **P3 · v0.3 Progression** | Feb | Plan across time | IndexedDB library; alternatives and several targets; levelling stages; `.build` export; read-only phone view; build library if permitted | M3 (saving), new |
| **P4 · v0.4 Market** | Mar | Budget-aware upgrades | poe.ninja prices (proxy Worker if needed); trade-site links from stat weights; budget constraint | M6 (trade) |
| ~~**P5 · v0.5 Editors**~~ | — | **Dropped (D32).** We advise; PoB and the game edit | Changes go back as a PoB code (D26) and a `.build` file (D28) | ~~M7–M10~~ |
| **Later** | — | — | Optional AI tool-calling mode; live research; loot filter tips; M11–M12 polish; desktop; crafting; Rust (only if benchmarks demand it); account import (when GGG reopens applications) | M4, M11–M15 |

These are planning ranges, not promises. Major PoE 2 patches will cost a few days each.

**Why the upgrade engine comes before the editors** (the original reasoning still holds):

- It is the feature set you picked for newer players, and it's what PoB doesn't do.
- It needs no editors: every "what if" is an engine swap-in.
- Full PoB-code round-tripping means you keep editing in PoB2 and view or compare here. Since D32 there are no
  editors to wait for: the editors in Phase 3 below are kept as history only.

- The AI advice depends on it: with ranked, measured options, free models give good answers (D2).

---

## 6. Milestones

### Phase 0: Foundations

#### M0 · Spikes and setup (2–3 weeks)
**Goal:** retire the biggest technical risks before building anything pretty.

> **Status (2026-12-04): technical exit criteria met.** 27/27 golden builds match native PoB2 bit for bit in the browser; a build loads and fully recalculates in ~0.37 s; the main tree renders at ~145 fps. Still to do: **send** the GGG OAuth and poe.ninja drafts in `docs/outreach/`, push to GitHub so CI runs for the first time, and three items that were skipped: lint/format, Cloudflare Pages previews, and the pob.cool and guide-site terms checks. Details in [docs/m0-report.md](docs/m0-report.md).

- **Engine spike:** compile Lua (5.2 in the end; see Architecture) + `bit` to WebAssembly. Boot PoB2 through its `HeadlessWrapper.lua` in a browser worker, load a build code, and read out DPS, life and EHP. Audit PoB2 for LuaJIT-only features and for native modules that need shims (build-code compression, curl, file access).
- **Parity check:** run the same 10 builds through native PoB2 (LuaJIT) and the browser engine, and confirm identical numbers.
- **Performance baseline:** time engine boot, build load, full recalc and a single what-if, for light and heavy builds.
- **Tree spike:** render the PoE 2 tree from PoB2's tree data in PixiJS, with pan and zoom at 60 fps.
- **Prior art:** study pob.cool, a community browser port of PoB, to see how others ran PoB's Lua in a browser.
- **Start long-lead items now:**
  - Apply for a GGG OAuth client, and confirm that PoE 2 characters are available to third-party apps.
  - Ask poe.ninja about usage terms for its builds and economy data.
  - Check guide sites' terms for importing their published PoB links.
- **Setup:** monorepo, lint/format, CI, Cloudflare Pages preview deploys.

**Exit:** browser numbers match native PoB2 on 10 builds, the tree renders smoothly, and the OAuth application is submitted.
**Pivot signal:** if browser recalcs stay too slow for interactive use (over ~1 s for typical builds) after tuning, choose between (a) desktop-first with Tauri running native LuaJIT, or (b) pulling the Rust engine forward.

#### M1 · Engine bridge and same-day pipeline (3–4 weeks)
- **Typed command API:** `loadBuild`, `exportCode`, `getSnapshot`, `getBreakdown(stat)`, `evaluate(changes)`, `nodePower(metric)`, plus edit commands (stubbed until the editors exist).
- **Snapshot model:** stats, per-skill DPS, defences, tree, items, gems, config. Serialisable and diffable.
- **Catalogue extraction:** run PoB2's data loaders natively in CI and dump JSON plus generated TypeScript types. Convert tree sprites to WebP atlases.
- **Golden suite:** 50–100 build codes covering every ascendancy and the major damage types. The expected output is native PoB2 from the *same* release. Compare the full output table and require an exact match.
- **Release pipeline:** a GitHub Action polls PoB2 releases every 30 min, then pulls the tag, extracts data, bundles, runs the golden suite and deploys.
  - On failure it keeps the previous version live, opens an issue and pings you (Discord webhook or email).
  - Each run produces a release diff report (which numbers changed vs the last release), for information only.
- **Versioning:** each saved build records its data version. The app footer shows "PoB2 vX.Y.Z", and builds saved on an older version are flagged when they're recalculated.

**Exit:** a PoB2 release goes from tag to deployed with zero manual steps, and the golden suite is at 100%.

#### M2 · Design system and app shell (2–3 weeks)
- **Tokens:**
  - Dark-first neutral palette, with PoE rarity, gem and currency colours as accents.
  - Type scale: a clean UI sans, plus a display face for item names.
  - Spacing and motion.
- **Core components:**
  - Item card: a modern take on the in-game frame.
  - Gem chip, stat row with delta indicator, tooltip/popover system.
  - Compact number formatting (1.2M, 34.5k).
  - Tables, tabs, drawers, command palette (Ctrl+K), toasts.
- **Workspace shell:**
  - Canvas in the centre, resizable side panels, a stats sidebar that's always visible.
  - A top bar with a build switcher.
  - Keyboard shortcuts and undo/redo plumbing.
- Visual regression tests for components.

**Exit:** the shell looks finished with placeholder content, and nothing feels "made in 1998".

### Phase 1: See it

#### M3 · Polished build viewer → v0.1 (4–5 weeks)
*First usable milestone (personal use).*

- **Import:**
  - Paste a PoB2 code or a pobb.in link (via the proxy), or open a file.
  - Drag and drop, or Ctrl+V anywhere.
- **Tree:**
  - Shows the allocated path, ascendancy, jewels and weapon-set points.
  - Search with highlighting.
  - Node tooltips with plain-language summaries.
- **Gear:**
  - Paper-doll layout.
  - Item cards with labelled mods (implicit, prefix/suffix, rune/soul core, corrupted).
  - Flasks and charms.
- **Skills:** skill groups with their supports. Pick the main skill and watch the stats update.
- **Stats sidebar:** offence and defence summaries, resistances with cap bars, EHP and max hit per damage type.
- **"Why?" breakdowns** (the fix for opaque numbers), built on PoB's own breakdown data:
  - DPS as a waterfall: base → added → increased → more → crit → speed → final.
  - Defences as layers: life/ES, mitigation per damage type, avoidance.
- **Config, read-only and in plain language:** "Assumes: enemy is a boss, you are on full life, …"
- **Saving:** export back to a PoB2 code, save to the browser library, browse a build list.
- **Glossary v1:** plain-language explanations of the ~50 most common stats and mechanics.

**Exit:** every corpus build displays correctly, import → export → import is lossless, and you reach for this instead of PoB to look at builds.

#### M4 · GGG character import (2–3 weeks)

> **Status (2026-12-05): postponed.** GGG's developer docs say they are currently unable to process new OAuth
> applications, so there's no way to read a player's characters. Pasting a PoB code stays the main way in (D11).
> The outreach draft is kept for when applications reopen.

- **Sign-in:** "Sign in with Path of Exile" (OAuth with PKCE; the token exchange goes through the proxy if GGG requires a confidential client). Tokens stay in the browser.
- **Import:** a character list (league, class, level) → import tree, gear and gems. The conversion uses PoB2's own character-import code through the engine, for parity.
- **Re-import in place:** keeps your config and notes, and shows "what changed since last import".
- **Fallback while OAuth approval is pending:** look up public characters through poe.ninja, if their terms allow it.

**Exit:** your own character is imported and viewable in under 30 seconds.

### Phase 2: Improve it (the newer-player headline)

#### M5 · Find builds and compare (5–6 weeks)

> **Status (2026-12-05):** compare with a pasted target is done in v0.1 (stats, gems, passives on the tree, gear
> mods). Build search waits for permission: poe.ninja's build endpoints are internal (D8). Until then, the options
> are pasted guide links and a library the guild shares (P3).

- **Build search:**
  - poe.ninja ladder builds, filtered by class, ascendancy, main skill and key uniques, with popularity stats.
  - Guide-site links (Maxroll etc.), recognised on paste and imported through the PoB links they publish, within each site's terms.
  - Any pobb.in link or PoB code.
- **Compare view, "You vs Target" side by side:**
  - **Tree overlay:** shared, target-only and yours-only nodes, in a colour-blind-safe palette with patterns.
  - **Gems:** missing skills, missing supports, level and quality gaps.
  - **Gear:** slot by slot, the target's item against yours.
  - **Stats:** headline numbers diffed, with "why" breakdowns.

**Exit:** import your character, pick a ninja build, and see a clear diff in under a minute.

#### M6 · Upgrade plan and trade → v0.2 (4–5 weeks)

> **Status (2026-12-05):** split.
> - **Upgrade ranking moves up into P2,** the MVP (D13). It goes beyond the target's items: reachable notables
>   and compatible supports too, ranked with constraints such as fixing resistances first. P2 also adds tiered
>   diagnostics and a sandbox.
> - **Measured cost:** one `whatif` takes 12–23 ms, and about 85 candidates take 1–2 s per build.
> - **Prices and trade move to P4,** as trade-site links only (D8).
> - **AI advice (done in v0.1)** already uses the same `whatif` path for its suggestions.

- **Upgrade ranking:**
  - For each gear slot and gem, swap the target's version into *your* build (engine `evaluate`) and rank by DPS/EHP gain.
  - The result reads like "Your biggest upgrades: 1. Gloves (+38% DPS) 2. Add a missing support (+12%) …" and is saved with the build as a checklist.
- **Price estimates:** uniques, gems and currency from poe.ninja economy data (cached in the proxy), attached to upgrade items ("~2 div").
- **Find-upgrade search:**
  - For each slot, compute stat weights from the engine and build a weighted search for the PoE 2 trade site.
  - **Default: "Open on trade site"**, which needs no API calls.
  - Optional: in-app results through the proxy, ranked by the real gain when each result is swapped into your build.
  - Requests are always user-initiated and respect GGG's rate-limit headers.
- **Rare item price check:** a rough estimate from a similar-items search, clearly labelled as rough.

**Exit:** go from "import character" to "found an affordable upgrade for my weakest slot" in one sitting.

### Phase 3: Edit it

#### M7 · Passive tree editor (4 weeks)
- **Allocating:**
  - Click to allocate or refund.
  - Shortest-path preview on hover, drag to paint a path, a warning before a refund cascades.
- **Hover deltas** on every node and path: DPS, EHP, life and key stats.
- **"Best next points":** a node-power heatmap and ranked list (upgrade suggestions).
- **Search:**
  - By stat text, with synonyms ("cold res" finds Cold Resistance).
  - Filters for notables, keystones and sockets.
- **PoE 2 specifics:** attribute-choice nodes, weapon-set passive allocation, ascendancy picker, jewel sockets.
- **Versions:** multiple tree versions per build (e.g. levelling stages) with a diff overlay, plus undo/redo.

**Exit:** you plan a full tree noticeably faster than in PoB2 (time yourself on the same build).

#### M8 · Skills and gems editor (2–3 weeks)
- **Adding skills:** a searchable, tag-filtered list. Drag to reorder; enable or disable.
- **Supports:** only compatible ones are listed, ranked by DPS gain for this skill ("best supports").
- **Editing:** level and quality, a spirit budget meter, per-skill DPS, main-skill selection.

**Exit:** you build a full gem setup from scratch using the suggestions.

#### M9 · Visual item builder (4–5 weeks)
- **Rares:** slot → base picker (icons, implicits, requirements) → rarity → mod picker.
  - The mod picker lists only valid prefixes and suffixes for that base and item level, grouped by stat.
  - Tiers show their ranges, with roll sliders.
  - Runes, soul cores and corruption are supported.
- **Uniques:** search, pick a variant, set rolls with sliders.
- **Paste still works:** item text pasted anywhere is detected automatically.
- **Live feedback:** a delta while editing, comparison against the equipped item, and a per-build item stash.

**Exit:** you create a realistic rare in under a minute without pasting anything.

#### M10 · Configuration redesign → v0.5 (2 weeks)
- **Relevant options only:** shows just the options that matter for this build (from PoB2's config conditions), grouped as Enemy / You / Party & Buffs, with plain-language help.
- **Scenario presets:** Mapping, Pinnacle boss and custom, switchable from the stats sidebar.
- **Sensitivity hints:** which assumptions move the numbers most ("Enemy is shocked: +23% DPS").
- **An "Assumptions" chip** always visible next to DPS.

**Exit:** you can set up a boss scenario without reading the wiki. **At this point it replaces PoB2 for your own use.**

### Phase 4: Ship it

#### M11 · Guided mode, onboarding and accessibility (2–3 weeks)
- **First run, three doors:** Import my character / Paste a build / Find a build.
- **Guided flow:** Import → Pick a goal build → Your upgrade plan, with coach marks. Switch to the full workspace at any time.
- **Writing for newer players:** the full glossary, plus empty states and error messages.
- **Accessibility:** full keyboard navigation, WCAG AA contrast, colour-blind-safe diffs, reduced motion.
- **Usability test:** watch 3–5 newer players run through the guided flow and fix whatever trips them up.

**Exit:** a newer player completes the guided flow without help.

#### M12 · Hardening and the 1.0 decision (3 weeks)
- **Performance:**
  - A pass against the budgets in §7.
  - A service worker caches the engine and catalogue for fast repeat loads and offline viewing.
- **Data safety:**
  - Save-format versioning and migrations, plus autosave.
  - Back up and restore the whole library as one file.
- **Feedback:**
  - Opt-in error reporting.
  - "Report a wrong number", which attaches the build code.
- **Legal and credits:** PoB2's MIT notice, "Not affiliated with or endorsed by Grinding Gear Games", data-source attributions.
- **Short help pages.**
- **Decide:** stay personal, run a closed beta, or release publicly.

**Exit:** you'd be comfortable handing it to a stranger.

### Phase 5: Extend

#### M13 · Desktop app (2–3 weeks)
- A Tauri wrapper around the web build.
- Direct API calls, so no proxy is needed.
- Builds saved as local files.
- Auto-update and full offline use.

#### M14 · Crafting simulator (stretch, 4–6 weeks)
- Simulate currency on items from the item builder, using mod spawn weights.
- Show odds and expected cost (from poe.ninja prices) of hitting target mods, and compare strategies.
- Validate against odds the community already knows.

#### M15 · Rust engine (long-term track)
- **Goal:** your own engine, faster than Lua in WebAssembly, with identical numbers.
- **Approach:**
  - Implement the same command/snapshot API.
  - Run both engines in *shadow mode* in dev builds and diff every result.
  - Switch once the golden suite matches exactly for a whole league.
- **Porting order:** data model → mod parser (checked against every mod line in the data) → stat aggregation → defences → offence → skill special cases.
- **Conflict with same-day patches:** with your own engine, you have to port every PoB2 mechanic change yourself, which breaks "same day as PoB2". Keep the Lua engine as the patch-day default, and enable Rust for a release only once it passes that release's golden suite.

---

## 7. Cross-cutting rules (every milestone)

- **Golden suite stays at 100%.** Every wrong-number bug adds a corpus build.
- **Performance budgets** (targets; replace them with real numbers after the M0 baseline):

  | Metric | Target |
  |--------|--------|
  | First load to interactive | < 5 s |
  | Repeat load to interactive | < 2 s |
  | Recalc after an edit (typical build) | < 150 ms |
  | Single hover delta | < 50 ms |
  | Tree pan/zoom | 60 fps |
  | Full node-power heatmap | Fills in progressively, done < 5 s |

- **Plain-language content:** every new stat or mechanic shown in the UI gets a glossary entry.
- **Keyboard first:** every action is reachable from Ctrl+K.
- **Data-driven UI:** gems, items and tree all come from the catalogue, never hard-coded, so patches don't break the UI.
- **Patch buffer:** expect each major PoE 2 patch to cost a few days. The estimates include some slack.

---

## 8. Risks

| Risk | Impact | Mitigation |
|------|--------|-----------|
| Browser Lua is too slow (no JIT in WebAssembly) | High | Baseline in M0; worker thread, caching, debounced recalcs, progressive node power. Fallback: Tauri + native LuaJIT, or pull the Rust engine forward |
| Lua VM differences change numbers (LuaJIT vs Lua 5.2: `pairs`/`table.sort` tie order, string formatting, bit ops) | High: breaks "exact" | Golden suite compares native vs browser on every release; fix differences in shims, never by patching PoB code |
| PoB2 internals change between releases (headless entry points, data layout) | Medium | Pin release tags; a thin adapter layer; the pipeline fails safe and keeps the old version live |
| GGG OAuth approval is slow or refused, or PoE 2 characters aren't available | Medium | Apply in M0; M3 and M5 work without it; poe.ninja lookup fallback |
| Third-party terms (poe.ninja, guide sites, trade site) | Medium | Ask first, cache heavily, attribute, user-initiated requests only; "Open on trade site" by default |
| Game art and trademarks | Low–Medium | Follow GGG's fan-content guidance; disclaimer; keep "Path of …" out of the product name |
| Solo scope and burnout | High | Every phase ends with something usable; personal use first; crafting sim, desktop app and Rust are all optional |
| PoE 2 mechanics churn | Medium | Engine reuse absorbs most of it; data-driven UI |
| *Added 2026-12-05:* new players can't get a PoB code (no PoB desktop, no account import) | High | A "get your code" guide; accept pobb.in links if allowed; a target-first start; ask the guild at release |
| Free AI models give unusable answers | Medium | Rank first, then explain (D2); a test set of builds per recommended model; paid models optional |
| Memory peaks during ranking (724 MB Lua heap in a Node test) | Medium | Profile in the browser; lower PoB's GC pause in the web runtime; prune candidates |
| GGG changes the experimental `.build` format | Low–Medium | Version-check exports; keep the export behind one module |
| PoE 2 1.0 changes rules our problem checks rely on (resistance cap, penalties) | Medium | Re-check the problem rules against PoB2's 1.0 data on update day |

---

## 9. Open questions

- **Product name.** Avoid "Path of Building" and "Path of Exile" so it isn't confused with PoB and doesn't imply endorsement. *Still open; POETool for now.*
- ~~Monetization.~~ *Settled: free.* GGG's developer docs don't allow their IP to generate commercial revenue.
- **Mobile.** *To investigate in P3:* a read-only phone view of the plan, for checking while playing on PC.
- **Guide sites.** Import pasted links only, or approach Maxroll and similar sites about a partnership or permission for search?
- ~~Open source.~~ *Settled:* the repo is public under MIT (since the guild release).
- **poe.ninja permission** for build data (the draft is in `docs/outreach/`, unsent).
- **ritzcar.dev homepage:** what it should hold (D14).

---

## 10. Immediate next steps

*Updated 2026-12-05.* M0's week-1 list is done, apart from the outreach: GGG's OAuth applications are closed, and poe.ninja is still to contact.

**P0, guild release (by 10 December):**

1. ~~Merge the open pull requests: AI advice, Cloudflare deploy, these docs.~~ Done 5 Dec (#1, #2).
2. ~~The owner saves the Cloudflare API token as the `CLOUDFLARE_API_TOKEN` repository secret.~~ Done 5 Dec.
   https://poe2.ritzcar.dev is live, and PR previews work.
3. Check the live site with a real character, and AI advice with a real free OpenRouter key (the owner's account).
4. ~~"Get your PoB code" guide on the start page, replacing the disabled account sign-in, plus easy updates
   from the live character (re-import in PoB, paste anywhere).~~ Done (#4: poe.ninja's Copy PoB code, build profiles).
5. ~~Passive tree node icons from PoB2's own tree art~~ (done: `pnpm catalog:art`). ~~PoB-style hover
   details for passives, items and gems~~ (done: host.lua `tooltip`, D19).
6. Add the Discord link, then post the release in the guild ([docs/guild-release.md](docs/guild-release.md)).

**P1, launch week:**

1. Update to PoB2's 1.0 release as soon as it ships, and re-check the problem rules.
2. Triage guild feedback; wrong numbers first.
3. ~~A scheduled check for new PoB2 releases.~~ Done: **Check for a PoB2 release** runs daily and reports
   a newer tag, pushes a `pob2-<tag>` branch with the bump and opens an issue with a compare link
   ([docs/guild-release.md](docs/guild-release.md#updating-to-a-new-pob2-release)). It opens a PR instead
   once the owner turns on "Allow GitHub Actions to create and approve pull requests" (optional).
4. ~~Clear message when a build uses 1.0 content that PoB2 doesn't know yet.~~ Done (D22): a newer
   tree is refused with its reason; newer items, gems and passives get a note naming them.
