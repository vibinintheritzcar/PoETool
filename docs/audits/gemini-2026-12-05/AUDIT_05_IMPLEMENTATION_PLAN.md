# Audit 05 — Implementation Plan, Dependency Graph & Final Health Assessment

*Covers Audit Phases 9 and 10 · Consolidates all findings from `AUDIT_01`–`AUDIT_04` with strict separation of Severity vs Priority.*

---

## 1. Critical Path & Dependency Analysis (Phase 9.3)

The **critical path toward reliable, PoB-authoritative AI build optimization** is:

```mermaid
flowchart LR
    T01["TASK-01\nFix Character Switcher\n(BUG-001)"]
    T02["TASK-02\nHarden WASM/Lua Security\n(SEC-001, SEC-002, SEC-003)"]
    T03["TASK-03\nFix whatif Isolation &\nValidation (BUG-004..008)"]
    T04["TASK-04\nWorker Queue, GC &\nRevision ID (STATE-001, PERF-001, BUILD-001)"]
    T05["TASK-05\nReal PoB Sandbox Stack\n(CALC-001, BUG-003)"]
    T06["TASK-06\nFull Stats, MaxRes &\nConfig Export (CALC-002..004, AI-001)"]
    T07["TASK-07\nDeterministic Upgrade Engine\n(UX-002, AI-002, PERF-002)"]
    T08["TASK-08\nAI Over Ranked Steps +\nOpenRouter Hardening (BUG-011, REL-001, SEC-005..006)"]
    T09["TASK-09\nPoB2 Game-Data Index &\nResearch Citations (AI-005)"]

    T02 --> T03 --> T04 --> T05
    T04 --> T06 --> T07 --> T08 --> T09
```

**Why this order matters (Avoiding Rework):**
- **Do NOT build the Deterministic Upgrade Engine (`TASK-07`) or expand AI actions before `TASK-02`–`TASK-04`:** Running 85+ `whatif` calls without periodic GC (`PERF-001`), serialized worker execution (`STATE-001`), and `whatifGem` isolation (`BUG-006`) will leak hundreds of megabytes of WASM RAM and corrupt build state.
- **Do NOT tune AI prompts before `TASK-06` and `TASK-07`:** Today's AI is forced to guess from 200 unranked options without Armour/Evasion/Spirit/`<Config>`. Fixing context (`TASK-06`) and pre-ranking via PoB (`TASK-07`) makes even free models dramatically more accurate.
- **Independent tracks (can run in parallel):** `TASK-01` (UI nav trap), `TASK-10` (UI/PixiJS bugfixes & WCAG AA), `TASK-11` (Vitest test harness & expanded parity), and `TASK-12` (CI supply-chain pinning).

---

## 2. Prioritized Implementation Plan (Phases 9.1, 9.2, 9.4)

### Phase A — Project Stabilization & Security (P0 — Immediate, Pre-Launch)

| Task ID | Description | Addresses | Priority / Sev | Complexity | Dependencies | Relevant Files | Acceptance Criteria & Validation |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **TASK-01** | **Unblock character switching & fix `#/plan?step=` deep links + `done` reload wipe** | `BUG-001`, `BUG-002`, `BUG-003` | **P0** / High | Small | None | `CharacterPage.tsx`, `JourneyHeader.tsx`, `PlanPage.tsx`, `journey.tsx` | (1) Player can import/switch character from `CharacterPage` & `JourneyHeader` at any time; (2) `#/plan?step=<id>` opens the target step on mount; (3) reloading preserves `done` for real characters. Validate via `pnpm typecheck` + manual/Playwright test. |
| **TASK-02** | **Harden WASM/Lua security: cap `ph_inflate`, remove prod `eval`, fix C memory/overflow bugs, add `lua_sethook`** | `SEC-001`, `SEC-002`, `SEC-003`, `SEC-004` | **P0** / High | Medium | None | `lpobhost.c`, `pt_api.c`, `lbit.c`, `host.lua`, `runtime.ts`, `extract-tree.mjs` | (1) `ph_inflate` rejects >16 MB decompressed payload cleanly; (2) `poetool.eval` removed from `host.lua` (replaced by `export_tree`); (3) `malloc` NULL checks & `bit_tohex(x, INT32_MIN)` safe; (4) `pnpm parity` stays 27/27 exact. |
| **TASK-03** | **Fix `whatif` correctness, isolation & validation** | `BUG-004`, `BUG-005`, `BUG-006`, `BUG-007`, `BUG-008` | **P0** / High | Medium | `TASK-02` | `packages/engine/lua/host.lua` | (1) `findGroup` errors on unmatched non-empty skill; (2) `whatifGear` validates base, caps 6 mods, rejects 100% unknown mods; (3) `whatifGem` computes `ProcessGemLevel` before `ProcessSocketGroup`, enforces PoE 2 support compatibility & 1-copy uniqueness, wraps restore in `pcall`; (4) `pnpm parity` 27/27 exact. |
| **TASK-04** | **Serialize Web Worker, add periodic Lua GC, and implement cryptographic `buildRevision` + provenance** | `STATE-001`, `PERF-001`, `BUILD-001` | **P1** / High | Medium | `TASK-03` | `engine.worker.ts`, `host.lua`, `fromEngine.ts`, `types.ts`, `protocol.ts`, `AskPanel.tsx` | (1) FIFO queue in `engine.worker.ts`; (2) `setpause(120)` + GC after loads/batches keeps Lua heap <180 MB across 27 builds; (3) SHA-256 `buildRevision` + `{ pobVersion, treeVersion, calculatedAt }` attached to `BuildView`/`AdviceResult`; stale advice invalidated; in-flight `AskPanel` checks revision. |

### Phase B — Calculation Integrity, PoB Context & Testing Foundation (P0–P1)

| Task ID | Description | Addresses | Priority / Sev | Complexity | Dependencies | Relevant Files | Acceptance Criteria & Validation |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **TASK-05** | **Replace linear multi-step `addStats()` with real PoB cumulative sandbox & PoB code export** | `CALC-001`, `UX-001` | **P0** / High | Medium | `TASK-04` | `host.lua`, `engine.worker.ts`, `journey.tsx`, `PlanPage.tsx`, `Compare.tsx` | (1) Checking multiple steps recalculates cumulatively in PoB2 (or explicitly labels estimates if fallback); (2) original PoB code never mutated; (3) "Export modified PoB code" produces valid PoB2 code matching desktop PoB. |
| **TASK-06** | **Export full PoB stats (`FullDPS`, `Spirit`, `Armour`, `Evasion`, `Minion.TotalDPS`, `*ResistMax`) and `<Config>` settings** | `CALC-002`, `CALC-003`, `CALC-004`, `AI-001` | **P1** / High | Medium | `TASK-04` | `host.lua`, `fromEngine.ts`, `stats.ts`, `CharacterPage.tsx`, `TargetPage.tsx`, `brief.ts` | (1) Minion builds display real DPS; (2) resistance checks use PoB `*ResistMax`; (3) active `<Config>` exposed in UI & AI brief with mismatch warning on `TargetPage`/`PlanPage`. |
| **TASK-11** | **Establish Vitest unit/integration & WASM API test suite** | `TEST-001` | **P1** / High | Medium | `TASK-02`, `TASK-03` | `package.json`, `packages/engine/`, `apps/web/src/data/` | (1) `pnpm test` runs in CI; (2) tests cover `load_code`/`export_code`, `whatif` isolation, zip-bomb rejection, `bit_tohex(INT32_MIN)`, `diff.ts`, `fromEngine.ts`, `stats.ts`; (3) golden corpus adds ≥3 complex/unique/minion builds. |

### Phase C — Core UX, Accessibility & OpenRouter Hardening (P1)

| Task ID | Description | Addresses | Priority / Sev | Complexity | Dependencies | Relevant Files | Acceptance Criteria & Validation |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **TASK-08** | **Harden OpenRouter integration, prompt injection defenses & key defaults** | `BUG-011`, `BUG-012`, `REL-001`, `SEC-005`, `SEC-006`, `SEC-007`, `AI-004` | **P1** / High | Medium | `TASK-04` | `openrouter.ts`, `brief.ts`, `AskPanel.tsx`, `AiPage.tsx` | (1) Verify preset model IDs + live catalog check + fallback; (2) 45 s timeout + retry/backoff + safe JSON extraction; (3) `<build_data>` prompt delimiters + length caps; (4) `remember` defaults to `false` + `replaceState` on PKCE callback; (5) real `usage` tokens/cost shown. |
| **TASK-10** | **Fix PixiJS leaks/bugs, WCAG 2.2 AA contrast & keyboard accessibility, and UI polish** | `BUG-009`, `BUG-010`, `BUG-013`, `BUG-014`, `A11Y-001`–`004`, `UI-001`, `NAV-001`, `MOB-001` | **P1** / Medium–High | Medium | None | `TreeView.tsx`, `TreePage.tsx`, `tokens.css`, `app.css`, `App.tsx`, `Rail.tsx`, `LabPage.tsx`, `index.html` | (1) Zero WebGL leaks / `releasePointerCapture` exceptions; (2) keyboard zoom/pan/fit & search-cycle on `TreePage`; (3) `<h1>` + skip link + focus on route change; (4) `--line-strong` ≥3:1 & `--dim` ≥4.5:1; (5) `Engine lab` gated from prod rail. |

### Phase D — Build Intelligence, Game Data, Research & Scale (P2)

| Task ID | Description | Addresses | Priority / Sev | Complexity | Dependencies | Relevant Files | Acceptance Criteria & Validation |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **TASK-07** | **Build Deterministic Upgrade Engine (`whatif_batch`) & real PoB stat breakdowns** | `UX-002`, `AI-002`, `PERF-002`, `SCALE-001` | **P1** / High | Large | `TASK-05`, `TASK-06` | `host.lua`, `apps/web/src/engine/`, `PlanPage.tsx`, `CharacterPage.tsx` | (1) Measures reachable notables, compatible supports & target swaps in <2 s without AI key; (2) ranks by objective + hard res-cap constraint; (3) AI selects & explains from pre-ranked steps; (4) `CharacterPage` shows real PoB stat breakdowns. |
| **TASK-09** | **Structured PoB2 Game-Data Index, Research Citations & AI Benchmark Harness** | `AI-005`, `AI-006`, `AI-003` | **P2** / High | Large | `TASK-07`, `TASK-08` | `tools/pipeline/`, `tools/eval/`, `apps/web/src/ai/` | (1) Build-time JSON index of PoE 2 gems/uniques/bases/passives synced to `pob2.version`; (2) citation schema with patch-staleness warnings; (3) 20-scenario AI benchmark passing ≥90% schema validity and 100% injection resistance. |
| **TASK-12** | **IndexedDB Build Library, `.build` Export, Diff Upgrades & CI/Cache Hardening** | `ARCH-001`, `ARCH-002`, `DATA-001`, `PERF-003`, `SEC-008`, `SEC-009`, `UX-003`, `UX-004`, `BUG-015` | **P2** / Medium | Large | `TASK-05` | `journey.tsx`, `diff.ts`, `_headers`, `bundle.ts`, `.github/workflows/*`, `docker.mjs` | (1) Multi-build IndexedDB library + JSON backup; (2) versioned immutable cache headers for `/engine/*` & `/catalog/*`; (3) digest-pinned Docker + lockfile `wrangler` + PoB2 commit SHA verification. |

### Phase E — Market, Discovery & Editors (P2–P3 — Post-MVP)
- **P4 Market:** Stateless Cloudflare Worker (`api.ritzcar.dev`) caching `poe.ninja` economy prices + budget-aware upgrade ranking + trade-site search links.
- **P3/P4 Discovery:** Curated guild/community build library + `pobb.in` import (pending terms) + poe.ninja ladder integration if/when permission is granted.
- **P5 Editors:** Interactive passive tree, gem, item, and `<Config>` editors layered on top of the sandbox action stack.

---

## 3. Final Project Health Assessment (Phase 10)

### 3.1 Category Scores (1–10, Evidence-Grounded)

| Category | Score | Status | Evidence Summary |
| :--- | :---: | :--- | :--- |
| **Architecture** | **7.5 / 10** | Verified | Clean monorepo, zero-backend privacy model, unmodified PoB2-in-WASM bet proven (`D1`). Held back by single-slot `localStorage`, unserialized worker, and missing revision/sandbox model. |
| **Code Quality** | **7.0 / 10** | Verified | Clean, readable TypeScript (`pnpm typecheck` passes with 0 errors), disciplined CSS tokens. Weakened by navigation dead-end (`BUG-001`), silent Lua fallbacks (`BUG-004`/`005`), and PixiJS cleanup gaps (`BUG-009`). |
| **Security** | **6.0 / 10** | Verified | Strong CSP (`_headers`), zero XSS, solid PKCE crypto. Dragged down by unbounded `ph_inflate` zip bomb (`SEC-001`), prod `poetool.eval` (`SEC-002`), C `malloc`/`bit_tohex` bugs (`SEC-003`), default `remember=true` (`SEC-006`), and prompt injection (`SEC-005`). |
| **Reliability** | **5.5 / 10** | Verified | Engine parity is rock-solid, but OpenRouter has no timeouts/retries (`REL-001`), `done` wipes on reload (`BUG-003`), `whatifGem` has unguarded restore (`BUG-006`), and no Lua execution timeout (`SEC-004`). |
| **Performance** | **6.5 / 10** | Verified | Fast WebGL tree (~145 fps) and 12–23 ms `whatif` in Node. Dragged down by 432 MB+ Lua heap growth (`PERF-001`), double `GetMiscCalculator()` (`PERF-002`), and ~6.2 MB assets lacking versioned immutable headers (`PERF-003`). |
| **Testing** | **3.5 / 10** | Verified | 27/27 golden parity is great for `load_xml` → `output()`, but **zero** unit, integration, E2E, security, `whatif`, `load_code`, or AI evaluation tests exist (`TEST-001`). |
| **UI (Visual Design)** | **8.0 / 10** | Verified | Cohesive, modern "Assembly Sheet" design system with restrained semantic color and clean typography. Minor polish items (`UI-001`, `A11Y-004`). |
| **UX (Usability & A11Y)** | **5.5 / 10** | Verified | Clear plain-language journey, but blocked by character-switch trap (`BUG-001`), broken `?step=` links (`BUG-002`), missing real-build breakdowns (`UX-002`), and mouse-only tree (`A11Y-003`). |
| **Build Analytics** | **2.5 / 10** | Verified | Basic single-target diff only; no popularity stats, build discovery, meta trends, or price analytics (blocked by poe.ninja/GGG API constraints). |
| **PoB Integration** | **8.0 / 10** | Verified | Unmodified PoB2 `v0.23.1` in WASM with 27/27 bit-exact LuaJIT parity is an extraordinary technical foundation. Gaps in `<Config>`, minion/dropped stats, and `whatifGem` isolation. |
| **Calculation Integrity** | **6.0 / 10** | Verified | Single-build calculations are 100% exact, **but** multi-step previews use linear `addStats()` (`CALC-001`), `<Config>` mismatches are hidden (`CALC-004`), `RESIST_CAP=75` is hardcoded (`CALC-002`), and provenance is missing (`BUILD-001`). |
| **AI Integration** | **5.5 / 10** | Provisional* | Smart BYOK PKCE + JSON-schema + PoB `whatif` validation loop. Untested with live OpenRouter keys (`BUG-011`, `TEST-001`); single-turn only; no token/cost tracking (`AI-004`). |
| **AI Reliability** | **4.5 / 10** | Provisional* | PoB catches broken stat deltas, **but** AI lacks `<Config>`/defensive context (`AI-001`), can fabricate impossible rare items (`BUG-008`), cannot self-correct (`AI-002`), and has no benchmark suite (`AI-006`). |
| **Research Capabilities** | **1.0 / 10** | Verified | Completely absent (`AI-005`). No PoE 2 structured knowledge base, patch notes index, or source citation system. |
| **Product Completeness** | **4.5 / 10** | Verified | Works as a v0.1 guild preview for single-character import + target diff, but core "Next best step" ranking, sandbox, library, discovery, and research are unbuilt. |
| **Scalability** | **6.5 / 10** | Verified | Static Cloudflare Workers hosting scales to massive traffic at \$0. Client-side scalability is bounded by 432 MB+ WASM RAM (`PERF-001`), single worker (`SCALE-001`), and `localStorage` (`ARCH-001`). |

*\*Marked Provisional because live OpenRouter API responses were not executed during this read-only audit.*

### 3.2 Executive Answers to Strategic Questions

1. **What are the biggest problems?** (a) Character-switch navigation trap (`BUG-001`), (b) linear multi-step math violating PoB-as-truth (`CALC-001`), (c) C/WASM zip bomb & prod `eval` (`SEC-001`, `SEC-002`), (d) 432 MB+ Lua heap bloat (`PERF-001`), (e) zero unit/integration/AI tests (`TEST-001`), and (f) missing deterministic upgrade ranking (`UX-002`).
2. **What is already working well?** Unmodified PoB2-in-WASM with 27/27 bit-exact parity, strict CSP key containment (`_headers`), clean "Assembly Sheet" UI/design system, and the core "AI suggests → PoB `whatif` measures" philosophy.
3. **What should absolutely NOT be rewritten?** The PoB2 WASM runtime + LuaJIT patch layer (`packages/engine/native/*`), the golden parity CI pipeline, the Cloudflare static-asset + CSP hosting model, and the Assembly Sheet visual design system.
4. **What provides the greatest improvement for the least effort?** `TASK-01` (fixing `BUG-001`, `BUG-002`, `BUG-003`) + `TASK-02`/`TASK-03` (hardening WASM and `whatif` validation) + `TASK-06` (exposing already-computed PoB stats & `<Config>`).
5. **Is the existing PoB integration suitable for deeper AI optimization?** **Yes**, once `whatifGem` isolation (`BUG-006`), periodic GC (`PERF-001`), worker serialization (`STATE-001`), and `whatif_batch` (`PERF-002`) are implemented. No Rust rewrite is needed.
6. **Is the existing AI architecture suitable for reliable build-aware reasoning?** **Not yet.** It needs full build context + `<Config>` (`TASK-06`), deterministic PoB pre-ranking (`TASK-07`), structured `BuildAction` validation (`TASK-03`/`TASK-05`), and real-key benchmarking (`TASK-09`).
7. **What is required for reliable AI-powered research?** (a) A build-time structured PoE 2 entity index extracted from `vendor/pob2/src/Data/`, (b) a lightweight caching Cloudflare Worker for `poe2wiki.net` + official patch notes, and (c) mandatory citation + patch-staleness tagging in the UI.
8. **What is the immediate next development priority?** **`TASK-01`** (fix `BUG-001`, `BUG-002`, `BUG-003` so guildmates aren't trapped and don't lose progress on reload), immediately followed by **`TASK-02`** & **`TASK-03`** (WASM security & `whatif` integrity).
9. **What is the greatest opportunity for product differentiation?** Combining **zero-install PoB2-exact deterministic upgrade ranking** with **plain-language, citation-backed AI explanations and a real PoB sandbox**—delivering the actionable personal build advisor that neither poe.ninja, PoB desktop, nor generic AI chatbots provide.
