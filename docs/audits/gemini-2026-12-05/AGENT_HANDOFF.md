# POETool — New Session Agent Handoff

*Self-contained engineering & product handoff generated from the Master Project Audit (2026-12-05, commit `36189c1`, PoB2 `v0.23.1`).*

---

## 1. Project Overview

**POETool** (`https://poe2.ritzcar.dev`) is a browser-only Path of Exile 2 build planner and upgrade assistant powered by **Path of Building PoE2's unmodified Lua calculation engine running as WebAssembly in a Web Worker**.

- **Stack:** pnpm monorepo (`Node >=22`), React 19 + TypeScript 7 + Vite 8 (`apps/web`), custom CSS tokens ("Assembly Sheet"), PixiJS 8 WebGL passive tree, PUC Lua 5.2.4 patched to LuaJIT semantics via Emscripten 4.0.10 (`packages/engine`), direct browser-to-OpenRouter BYOK/PKCE AI (`apps/web/src/ai`), Cloudflare Workers static assets (`wrangler.jsonc`, `_headers` CSP).
- **Zero backend / zero database:** All user builds and keys stay in the browser (`localStorage` today; IndexedDB planned in P3 per `docs/decisions.md` D5).
- **Workflow rules (`CLAUDE.md`):** Never push directly to `main` (branch → PR → CI parity/preview → owner merges). Run `pnpm typecheck` and `pnpm --filter @poetool/web build` before PRs; run `pnpm parity` whenever `packages/engine/` changes. After editing `packages/engine/lua/host.lua`, run `pnpm engine:bundle` (or copy to `apps/web/public/engine/host.lua`).

---

## 2. Non-Negotiable Architectural Principle

> **Path of Building calculates. Structured game data provides mechanical context. External research provides supporting evidence. The AI reasons and explains. The application validates and connects systems. The player decides.**

- **Never modify upstream PoB2 code (`vendor/pob2/`).** Runtime differences belong in `packages/engine/native/patch-lua.py` or `packages/engine/lua/host.lua`, and `pnpm parity` must remain 100% exact (27/27 builds).
- **PoB2 is the sole source of truth for numerical build calculations.** Never invent, approximate, or linearly sum multi-step DPS/EHP/resistance deltas as if they were exact PoB outputs.
- **Proposed build modifications must be validated through PoB2** whenever technically possible, and the original build must never be silently modified until explicit player approval.
- **Respect settled decisions in `docs/decisions.md`:** Permitted data sources only (D8 — no scraping poe.ninja builds or automating trade; no writing to game folders; keys stay in browser and go only to `openrouter.ai`).

---

## 3. Current Project State

- **What works:** Unmodified PoB2 WASM engine with 27/27 bit-exact LuaJIT parity; single-character PoB code import; plain-language character overview & resistance alerts; side-by-side target comparison & unranked diff; fast WebGL passive tree pan/zoom/search; strict CSP (`connect-src 'self' https://openrouter.ai`); single-turn BYOK OpenRouter AI advice with per-step PoB `whatif` validation.
- **What is broken (P0/P1):**
  - Users are trapped after loading any character — no UI button to switch/re-import a character (`BUG-001`).
  - Cross-page deep links `#/plan?step=<id>` are clobbered on mount (`BUG-002`).
  - Persisted `done` checklist is wiped on every page reload for real characters (`BUG-003`).
  - Multi-step previews/checkmarks linearly add deltas (`addStats`) instead of recalculating in PoB (`CALC-001`).
  - `whatifGem` silently falls back to `mainSocketGroup` (`BUG-004`), mutates `group.gemList` in-place with unguarded restore (`BUG-006`), and skips PoE 2 support uniqueness/compatibility checks (`BUG-007`).
  - `ph_inflate` has no output size cap (4 GB zip-bomb DoS, `SEC-001`) and `poetool.eval` ships in production `host.lua` (`SEC-002`).
- **What is incomplete / missing:** Deterministic upgrade engine ("Next best step" without AI, `UX-002`), real PoB stat breakdowns (`UX-002`), `<Config>` exposure/comparison (`CALC-004`), `FullDPS`/`Spirit`/`Armour`/`Evasion`/`Minion.TotalDPS` (`CALC-003`), build revision/provenance (`BUILD-001`), unit/integration/AI tests (`TEST-001`), structured PoE 2 knowledge & research citations (`AI-005`), IndexedDB build library (`ARCH-001`).
- **Unverified areas:** Live OpenRouter API calls with real keys (preset model IDs in `openrouter.ts:13, 217-229` unverified — `BUG-011`), live mobile/browser RAM profiling, live Cloudflare production headers.
- **Note on pre-existing local change:** `tools/pipeline/extract-tree.mjs` had 1 uncommitted line (`i = node.icon,`) before the audit. Do not accidentally commit or revert it without checking with the user.

---

## 4. Most Critical Findings (Reference Index)

Do not re-audit these—full evidence and line numbers live in the reports listed in `AUDIT_MASTER_INDEX.md`:

- **P0 (Fix First):** `BUG-001` (character-switch trap), `BUG-004` (`whatifGem` wrong-skill fallback), `BUG-006` (`whatifGem` in-place mutation/unguarded restore), `CALC-001` (linear multi-step `addStats`), `SEC-001` (unbounded zlib zip bomb), `SEC-002` (prod `poetool.eval`).
- **P1 (Next Wave):** `BUG-002` (`?step=` clobber), `BUG-003` (`done` wiped on reload), `BUG-005`/`007`/`008` (`whatif` validation), `BUG-009` (PixiJS leaks/pointer bugs), `BUG-011`/`012` (OpenRouter model IDs/structured default), `CALC-002`/`003`/`004` (`ResistMax`, dropped stats/minion DPS, `<Config>`), `BUILD-001` (revision/provenance), `STATE-001` (worker queue/race), `REL-001` (timeouts/retries), `SEC-003`/`004`/`005`/`006` (C `malloc`/`lbit`, Lua timeout, prompt injection, default `remember=true`), `PERF-001` (432 MB Lua heap), `TEST-001` (no test suite), `UX-001`/`002`, `A11Y-001`/`003`/`004`, `AI-001`/`002`.

---

## 5. Ordered Development Backlog (Summary)

Full acceptance criteria and dependency graph are in `AUDIT_05_IMPLEMENTATION_PLAN.md`:
1. **`TASK-01` (P0, Small — Recommended First Assignment):** Fix `BUG-001`, `BUG-002`, `BUG-003` (character switcher, `?step=` deep links, `done` reload persistence).
2. **`TASK-02` (P0, Medium):** Harden WASM/Lua security (`SEC-001`, `SEC-002`, `SEC-003`, `SEC-004`).
3. **`TASK-03` (P0, Medium):** Fix `whatif` isolation & validation (`BUG-004`–`BUG-008`).
4. **`TASK-04` (P1, Medium):** Worker FIFO queue, periodic Lua GC, SHA-256 `buildRevision` + provenance (`STATE-001`, `PERF-001`, `BUILD-001`).
5. **`TASK-05` (P0, Medium):** Real PoB cumulative sandbox & PoB code export (`CALC-001`, `UX-001`).
6. **`TASK-06` (P1, Medium):** Export full PoB stats, `*ResistMax`, `Minion.TotalDPS`, and `<Config>` (`CALC-002`–`004`, `AI-001`).
7. **`TASK-11` (P1, Medium):** Vitest unit/integration + WASM API test suite (`TEST-001`).
8. **`TASK-08` (P1, Medium):** OpenRouter hardening, prompt injection delimiters, `remember=false`, real `usage` (`BUG-011`, `BUG-012`, `REL-001`, `SEC-005`–`007`, `AI-004`).
9. **`TASK-10` (P1, Medium):** PixiJS leak/pointer fixes & WCAG 2.2 AA accessibility (`BUG-009`, `A11Y-001`–`004`, `UI-001`, `NAV-001`, `MOB-001`).
10. **`TASK-07` (P1, Large):** Deterministic upgrade engine (`whatif_batch`) & real PoB stat breakdowns (`UX-002`, `AI-002`, `PERF-002`).

---

## 6. Important Technical Context (Avoid Breaking Existing Systems)

- **Worker & Lua sync:** `apps/web/src/engine/engine.worker.ts` loads `/engine/host.lua` from `apps/web/public/engine/host.lua`, NOT directly from `packages/engine/lua/host.lua`. Always sync via `pnpm engine:bundle` when editing `host.lua`.
- **Single Lua VM:** `engine.worker.ts` shares one Lua state (`loadedCode` tracks the active build). Never run concurrent async calls against the worker until `TASK-04` adds a FIFO queue.
- **CSP (`apps/web/public/_headers`):** `connect-src 'self' https://openrouter.ai`. Any new external endpoint will be blocked unless explicitly added to `_headers` (and approved under D8).
- **PixiJS eval-free mode:** `TreeView.tsx` uses `pixi.js/unsafe-eval` because CSP omits `'unsafe-eval'`. Keep that import intact.
- **Dev server port:** `5180` (`apps/web/vite.config.ts:17`), not `5173`.
- **Formatting:** Prettier with `--print-width 140` (`CLAUDE.md:9`).

---

## 7. Recommended Next-Session Assignment (`TASK-01`)

### Objective
Fix three confirmed user-facing P0/P1 state and navigation bugs so players can freely switch/update their character, follow cross-page step deep links, and retain completed plan checkmarks across reloads.

### Reason for Priority
`BUG-001` traps every player who tries the example or wants to paste an updated PoB code; `BUG-002` breaks every cross-page "See the fix / Replace / Swap" link; `BUG-003` destroys user checklist progress on every refresh. All three are small, zero-dependency frontend fixes with immediate impact for the guild release.

### Relevant Files
- `apps/web/src/pages/CharacterPage.tsx` (add "Change character" flow mirroring `TargetPage.tsx:105-107`)
- `apps/web/src/components/JourneyHeader.tsx:42` (optional switcher affordance)
- `apps/web/src/components/Rail.tsx:69` (review brand link behavior)
- `apps/web/src/pages/PlanPage.tsx:15-25` (fix `useEffect` clobbering `focusStep` on mount)
- `apps/web/src/state/journey.tsx:174-200` (preserve `done` during initial startup hydration)

### Expected Outcome & Implementation Guidance
1. **`BUG-001`:** Add a "Change character" button on `CharacterPage` (same pattern as `TargetPage.tsx:105-107`) that toggles `ImportBox` inline or navigates to `#/start`, allowing players to paste a new PoB code or clear the example at any time.
2. **`BUG-002`:** In `PlanPage.tsx:23-25`, store the previous `j.advice?.at` in a `useRef` and call `setOpen(undefined)` only when `j.advice?.at` *changes* after mount, preserving `#/plan?step=<id>` on initial navigation.
3. **`BUG-003`:** In `journey.tsx:180, 191-196`, add an optional `{ preserveDone?: boolean }` parameter to `importCode` and pass `{ preserveDone: true }` when hydrating the saved character code on mount (keeping `setDone([])` when the user actively imports a *different* character).

### Dependencies
None. Can be implemented immediately on a new branch.

### Acceptance Criteria
- [ ] Loading the example or pasting a real PoB code still allows switching to a different character via UI without editing the URL.
- [ ] Clicking "See the fix" (`CharacterPage`), "Replace in step N" (`GearPage`), or "Swap in step N" (`SkillsPage`) opens `PlanPage` with that exact step expanded.
- [ ] Checking off a step on a real character and refreshing the browser preserves the checked state.
- [ ] Importing a *new* character code still clears stale `done` IDs from the previous character.

### Validation & Tests to Run
```powershell
pnpm typecheck
pnpm --filter @poetool/web build
```
Manually verify all 4 acceptance criteria in `pnpm dev` (`http://localhost:5180`).

---

## 8. Instructions for the Next Agent

1. Read `AGENT_HANDOFF.md` (this file), `AUDIT_MASTER_INDEX.md`, and `AUDIT_01_ENGINEERING_SECURITY.md` (for `BUG-001`, `BUG-002`, `BUG-003`).
2. Read `CLAUDE.md` and `PROJECT_CONTEXT.md` for repo workflow conventions.
3. Inspect the exact files listed in Section 7 to verify line numbers and current behavior.
4. Create a short implementation plan and implement **only `TASK-01`** on a new git branch (never push to `main`).
5. Run `pnpm typecheck` and `pnpm --filter @poetool/web build`, plus manual verification.
6. Do not repeat the full audit unless new evidence contradicts it; update `AGENT_HANDOFF.md` / `AUDIT_MASTER_INDEX.md` once `TASK-01` is merged.
