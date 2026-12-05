# POETool: Milestone Plan

*A friendlier, modern build planner for Path of Exile 2, built on Path of Building PoE2's calculation engine.*

Drafted 2026-12-04 from a 25-question planning session. "POETool" is a working name (see [Open questions](#9-open-questions)).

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
   Stateless proxy (Cloudflare Worker): forwards + caches
     ├─ GGG account API (characters)    ├─ PoE 2 trade search/fetch
     ├─ poe.ninja builds & prices       └─ pobb.in raw build codes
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
| Components | Radix primitives + Tailwind (shadcn-style: you own the code) | Accessible and fully restyleable |
| Passive tree | PixiJS (WebGL) | Thousands of nodes at 60 fps with zoom and pan |
| State | Zustand for UI state; engine snapshots for build state; TanStack Query for network | Simple, and keeps the engine the source of truth |
| Engine bridge | Web Worker + a small typed RPC | The UI stays responsive during calcs |
| Lua runtime | PUC Lua 5.2 (patched to LuaJIT semantics) + LuaBitOp-compatible `bit` via Emscripten | Parity with PoB's LuaJIT target; proven identical on the golden suite in M0 |
| Storage | IndexedDB (Dexie) + file export/import | Browser-only saving |
| Proxy + hosting | Cloudflare Worker + Cloudflare Pages | Free tier, stateless, one platform |
| CI / pipeline | GitHub Actions | Polls PoB2 releases, runs tests, deploys |
| Tests | Vitest, Playwright (E2E + screenshots), golden suite | Golden suite = native LuaJIT PoB2 vs browser engine |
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

| Phase | Milestones | Est. weeks | Ends around (at ~30 h/wk) | Release |
|-------|-----------|-----------|---------------------------|---------|
| 0 · Foundations | M0–M2 | 7–10 | Month 2–2.5 | none |
| 1 · See it | M3–M4 | 6–8 | Month 3–4 | **v0.1**: viewer + character import |
| 2 · Improve it | M5–M6 | 9–11 | Month 5.5–6.5 | **v0.2**: find builds, compare, upgrade plan, trade |
| 3 · Edit it | M7–M10 | 12–14 | Month 8.5–10 | **v0.5**: replaces PoB2 for you |
| 4 · Ship it | M11–M12 | 5–6 | Month 9.5–11 | **v1.0** candidate |
| 5 · Extend | M13–M15 | ongoing | none | Desktop, crafting sim, Rust engine |

These are planning ranges, not promises. Heavy use of Claude for implementation may shorten them, and major PoE 2 patches will cost a few days each.

**Why Phase 2 comes before the editors:**

- It is the feature set you picked for newer players, and it's what PoB doesn't do.
- It needs no editors: every "what if" is an engine swap-in.
- Full PoB-code round-tripping means you can keep editing in PoB2 and view or compare here until the editors land.

If you'd rather replace PoB for your own planning sooner, swap Phases 2 and 3. Neither depends on the other.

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
- **Sign-in:** "Sign in with Path of Exile" (OAuth with PKCE; the token exchange goes through the proxy if GGG requires a confidential client). Tokens stay in the browser.
- **Import:** a character list (league, class, level) → import tree, gear and gems. The conversion uses PoB2's own character-import code through the engine, for parity.
- **Re-import in place:** keeps your config and notes, and shows "what changed since last import".
- **Fallback while OAuth approval is pending:** look up public characters through poe.ninja, if their terms allow it.

**Exit:** your own character is imported and viewable in under 30 seconds.

### Phase 2: Improve it (the newer-player headline)

#### M5 · Find builds and compare (5–6 weeks)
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

---

## 9. Open questions

- **Product name.** Avoid "Path of Building" and "Path of Exile" so it isn't confused with PoB and doesn't imply endorsement.
- **Monetization.** Assumed free. Revisit at the M12 release decision.
- **Mobile.** A read-only phone view, or none?
- **Guide sites.** Import pasted links only, or approach Maxroll and similar sites about a partnership or permission for search?
- **Open source.** Opening the repo could attract PoB-community contributors, but adds maintenance. Decide at M12.

---

## 10. Immediate next steps (M0, week 1)

1. ✅ Create the monorepo skeleton and CI. (CI is written but hasn't run until the repo is on GitHub.)
2. ✅ Vendor a pinned PoB2 release; get `HeadlessWrapper.lua` running natively under LuaJIT and print a build's DPS.
3. ✅ Compile Lua + `bit` to WebAssembly and run the same build in a browser worker; compare the numbers. (Lua 5.2, not 5.1.)
4. ⏳ Submit the GGG OAuth application and contact poe.ninja (both have lead time). Drafts are in `docs/outreach/`.
5. ✅ Start the golden corpus with 10 diverse PoE 2 build codes (27 synthetic builds, one per ascendancy plus extras).
