# POETool — Project Overview & Architecture Map

*Audit Baseline: 2026-12-05 · Repo Commit `36189c1` · PoB2 Pinned Release `v0.23.1` (PoE 2 tree `0.5`)*

---

## 1. Project Description

**POETool** (`https://poe2.ritzcar.dev`) is a browser-only Path of Exile 2 build planner and upgrade assistant powered by **Path of Building PoE2's unmodified Lua calculation engine compiled to WebAssembly**. Players paste a Path of Building build code, optionally paste a target build code, inspect plain-language stats and gaps, view their passive tree/gear/skills, and optionally ask an AI assistant (Bring-Your-Own-Key via OpenRouter) for build advice where every suggested change is evaluated by PoB2's engine via `whatif` before being presented as a plan step.

- **Current maturity:** Pre-guild v0.1 release (targeting PoE 2 1.0 launch on 11 December 2026).
- **Deployment model:** Static assets on Cloudflare Workers (`wrangler.jsonc`, zero backend, zero database, zero user accounts, zero telemetry).
- **Non-negotiable principle:** Path of Building PoE2 is the single authoritative source of truth for numerical build calculations.

---

## 2. Technology Stack

| Layer | Technology | Version / Notes | Source |
| :--- | :--- | :--- | :--- |
| Monorepo | pnpm workspaces | `pnpm@12.23.0`, Node `>=22` (CI uses Node 24) | `package.json`, `pnpm-workspace.yaml` |
| Frontend | React + TypeScript + Vite | React `^19.3.1`, TS `^7.0.2`, Vite `^8.4.1` | `apps/web/package.json` |
| Styling & Icons | Custom CSS tokens ("Assembly Sheet") + `lucide-react` | `lucide-react@^1.87.0`, self-hosted Archivo variable font | `apps/web/src/styles/tokens.css`, `app.css` |
| Passive Tree Renderer | PixiJS (WebGL, eval-free mode) | `pixi.js@^8.23.0` | `apps/web/src/tree/TreeView.tsx` |
| Calculation Engine | Path of Building PoE2 (`v0.23.1`) on PUC Lua 5.2.4 → WASM | Compiled via Emscripten `4.0.10` (`emscripten/emsdk:4.0.10`), patched to LuaJIT semantics + `lbit.c`, `luautf8` `0.1.6`, zlib | `packages/engine/native/*`, `pob2.version` |
| Engine Bridge | Dedicated Web Worker + typed postMessage RPC | Single worker, ES module format | `apps/web/src/engine/*` |
| AI Integration | OpenRouter REST API (direct from browser, BYOK + PKCE OAuth) | Non-streaming JSON mode (`json_schema` / `json_object`) | `apps/web/src/ai/*` |
| Persistence | Browser `localStorage` + `sessionStorage` | `poetool.journey.v1`, `poetool.advice.v1`, `poetool.ai.v1`, `poetool.ai.pkce` | `journey.tsx`, `openrouter.ts` |
| Hosting & CI/CD | Cloudflare Workers Static Assets + GitHub Actions | PR parity + preview URLs (`workers.dev`); `main` deploys to `poe2.ritzcar.dev` | `.github/workflows/ci.yml`, `deploy.yml`, `wrangler.jsonc` |
| Database / Backend | **None** | Client-only by design (D7); IndexedDB planned for P3 (D5) | `docs/decisions.md` |

---

## 3. Repository Structure & Coverage

### 3.1 Inspected Directories & Files (100% Source Coverage)

| Path | Purpose | Inspection Status |
| :--- | :--- | :--- |
| `apps/web/src/App.tsx`, `main.tsx`, `app/*` | SPA entry, hash router (10 routes), external links | **VERIFIED** |
| `apps/web/src/pages/*` (11 pages) | `Start`, `Character`, `Target`, `Plan`, `Tree`, `Gear`, `Skills`, `Ai`, `Feedback`, `Lab`, `EmptyCharacter` | **VERIFIED** |
| `apps/web/src/components/*` (7 components) | `Rail`, `JourneyHeader`, `ImportBox`, `Compare`, `DiffPlan`, `StepPlate`, `AskPanel` | **VERIFIED** |
| `apps/web/src/ai/*` (3 files) | `openrouter.ts`, `brief.ts`, `advice.ts` | **VERIFIED** |
| `apps/web/src/data/*` (5 files) | `types.ts`, `fromEngine.ts`, `diff.ts`, `stats.ts`, `example.ts` | **VERIFIED** |
| `apps/web/src/engine/*` (3 files) | `client.ts`, `engine.worker.ts`, `protocol.ts` | **VERIFIED** |
| `apps/web/src/state/journey.tsx` | Global React Context state, `localStorage` persistence, import orchestration | **VERIFIED** |
| `apps/web/src/tree/*` (2 files) | `treeData.ts`, `TreeView.tsx` (PixiJS canvas) | **VERIFIED** |
| `apps/web/src/styles/*` (2 files) | `tokens.css`, `app.css` | **VERIFIED** |
| `apps/web/public/_headers`, `index.html`, `vite.config.ts` | CSP/security headers, SPA shell, Vite build config | **VERIFIED** |
| `packages/engine/lua/host.lua` | Headless PoB2 host API (`load_code`, `summary`, `details`, `export_code`, `advice_context`, `whatif`, `eval`) | **VERIFIED** |
| `packages/engine/native/*` (6 files) | `build.sh`, `patch-lua.py`, `pt_api.c`, `lpobhost.c`, `lbit.c` | **VERIFIED** |
| `packages/engine/src/*` (4 files) | `index.ts`, `runtime.ts`, `bundle.ts`, `parity.ts` | **VERIFIED** |
| `tools/pipeline/*` (7 files) & `tools/ref/*` (6 files) | PoB2 fetch, Emscripten build, bundle packer, tree extractor, golden corpus & parity runner | **VERIFIED** |
| `.github/workflows/*`, `wrangler.jsonc`, `package.json` | CI parity, Cloudflare deploy, monorepo scripts | **VERIFIED** |
| `docs/*`, `README.md`, `PROJECT_CONTEXT.md`, `MILESTONES.md`, `CLAUDE.md`, `NOTICE.md` | Architecture decisions, vision review, M0 report, release checklist | **VERIFIED** |

### 3.2 Excluded / Large Generated / Vendor Areas

| Path | Reason for Exclusion | Relevance |
| :--- | :--- | :--- |
| `vendor/pob2/` | Upstream Path of Building PoE2 (`v0.23.1`, unmodified per repo rule) | Source of Lua calculation logic and game data packed into `pob2.bundle.bin` (1,002 files). Not audited line-by-line as upstream third-party code. |
| `node_modules/`, `.cache/`, `.wrangler/` | Third-party dependencies and local tool caches | Dependency versions inspected via `package.json` files. |
| `.claude/worktrees/codex-34/` | Separate local git worktree from another agent session | Excluded from primary repo audit; noted as untracked local environment artifact. |
| `apps/web/.impeccable/review/*.png`, `tests/golden/builds/*`, `tests/golden/out/*` | Binary screenshots and 27 generated JSON/XML fixtures | `parity-report.json` and `_timings.json` inspected directly for empirical evidence. |

*Pre-existing working tree note:* `tools/pipeline/extract-tree.mjs` had 1 uncommitted line (`i = node.icon,`) prior to this audit. It was not modified by this audit.

---

## 4. Architecture Diagrams (CURRENT STATE vs RECOMMENDED STATE)

### 4.1 Current System Architecture (CURRENT STATE)

```mermaid
flowchart TB
    subgraph Browser["Browser Tab (SPA — React 19 + Vite)"]
        UI["Pages & Components\n(Start, Character, Target, Plan, Tree, Gear, Skills, Ai, Lab)"]
        State["JourneyProvider\n(React Context + localStorage)"]
        Tree["TreeView\n(PixiJS WebGL + tree-latest.json)"]
        AI["AI Pipeline\n(brief.ts → openrouter.ts → advice.ts)"]
        Worker["Engine Web Worker\n(engine.worker.ts)"]
        WASM["Lua 5.2.4 WASM + MEMFS\n(pob-lua.wasm + pob2.bundle.bin + host.lua)"]
    end

    CF["Cloudflare Workers Static Assets\n(poe2.ritzcar.dev + _headers CSP)"]
    OR["OpenRouter API\n(https://openrouter.ai/api/v1/*)"]

    CF -->|"HTML/JS/CSS + 4.75 MB bundle + 425 KB wasm"| Browser
    UI <--> State
    UI --> Tree
    UI --> AI
    State -->|"postMessage RPC"| Worker
    AI -->|"adviceContext / whatIf"| Worker
    Worker <-->|"C string bridge (pt_api.c)"| WASM
    AI -->|"Direct HTTPS + BYOK Bearer token"| OR
```

### 4.2 Build Import, Calculation & AI Validation Flow (CURRENT STATE)

```mermaid
sequenceDiagram
    participant User
    participant UI as AskPanel / PlanPage
    participant AI as brief.ts / advice.ts
    participant OR as OpenRouter API
    participant W as Engine Web Worker
    participant PoB as PoB2 WASM (host.lua)

    User->>UI: Paste PoB code
    UI->>W: loadCode(code)
    W->>PoB: load_code → summary + details + allocated_nodes
    PoB-->>UI: BuildView (9 headline stats, skills, gear, passives)

    User->>UI: Ask AI question
    UI->>W: adviceContext(code)
    W->>PoB: advice_context() (45 notables, 8 keystones, unused supports)
    PoB-->>AI: AdviceContext
    AI->>OR: POST /chat/completions (1 request, JSON schema)
    OR-->>AI: Answer + up to 5 suggestions (gem/passive/gear)
    loop For each suggestion (sequential, against BASE build)
        AI->>W: whatIf(code, change)
        W->>PoB: whatif(json) → { before, after }
        PoB-->>AI: Verified stat delta (or rejection reason)
    end
    AI-->>UI: AdviceResult (steps + leftOut)
    User->>UI: Tick "Done" on multiple steps
    Note over UI: CURRENT LIMITATION: Linearly sums deltas\n(addStats) instead of re-running PoB!
```

### 4.3 Recommended Target Architecture (RECOMMENDED STATE)

```mermaid
flowchart TB
    subgraph Browser["Browser Client"]
        UI["Unified PoE2 Workspace\n(Discover • Analyze • Optimize • Research)"]
        IDB["IndexedDB Build Library\n(Versioned Snapshots + Revisions + Provenance)"]
        UpEngine["Deterministic Upgrade Engine\n(Pre-ranks candidates via PoB before AI)"]
        Sandbox["Build Sandbox\n(Base PoB + Ordered Action Stack → Real PoB Recalc)"]
        Pool["Engine Worker Pool\n(Serialized queue + periodic GC + timeout guards)"]
        WASM["Hardened PoB2 WASM\n(No eval, capped inflate, full stats + Config API)"]
    end

    subgraph Edge["Stateless Edge Proxy (api.ritzcar.dev — Cloudflare Worker)"]
        PriceCache["poe.ninja Economy Cache"]
        Knowledge["Structured PoE2 Knowledge & Patch Index\n(PoB2 data + official patch notes + citations)"]
    end

    OR["OpenRouter API\n(BYOK, model routing, token budgets, optional deep mode)"]

    UI <--> IDB
    UI --> UpEngine
    UI --> Sandbox
    UpEngine --> Pool
    Sandbox --> Pool
    Pool <--> WASM
    UI -->|"Structured facts + ranked steps + citations"| OR
    UI -->|"Read-only game/price data (no keys/builds)"| Edge
```

---

## 5. Path of Building Integration Summary

- **Engine:** Unmodified `PathOfBuilding-PoE2` (`v0.23.1`) executed inside PUC Lua `5.2.4` compiled to WebAssembly via Emscripten `4.0.10`.
- **LuaJIT parity:** 8 exact-once C patches (`packages/engine/native/patch-lua.py`) + C modules (`lbit.c`, `lpobhost.c`, `luautf8`) + Lua shims (`host.lua`). Golden corpus parity: **27/27 builds exact match** (802–1,581 keys/build, tolerance `1e-9`) verified against native LuaJIT in CI.
- **API surface (`packages/engine/lua/host.lua`):** `info`, `load_xml`, `load_code`, `export_code`, `output`, `summary`, `details`, `allocated_nodes`, `advice_context`, `whatif`, `gc`, and development-only `eval` (shipped in production bundle — see `SEC-002`).
- **Performance (measured in Node/browser):** Boot ~1.9 s (Node) / 3.3–4.4 s (browser); `load_xml` 380–1,309 ms (median ~740 ms); `whatif` ~12–23 ms/candidate in Node; Lua heap peaks at ~432 MB after 27 loads without periodic GC (`PERF-001`).
- **Key gaps:** No `<Config>` inspection/editing (`CALC-004`), 4 exported summary stats (`FullDPS`, `Spirit`, `Armour`, `Evasion`) dropped in TS (`CALC-003`), `whatifGem` mutates `group.gemList` in-place (`BUG-006`), multi-step previews sum linearly instead of recalculating in PoB (`CALC-001`), no build revision/provenance tracking (`BUILD-001`).

---

## 6. OpenRouter AI Integration Summary

- **Auth:** Browser-only PKCE OAuth (`S256` + 16-byte random `state` in `sessionStorage`) or manual `sk-or-` key paste. Keys stored in memory or `localStorage["poetool.ai.v1"]` (note: "Remember on this device" defaults to `true` in `AiPage.tsx:35`, contradicting `openrouter.ts:2-3` — `SEC-006`).
- **Model selection:** Free-first (`openrouter/free` default), paid toggleable, fetches `GET /models` filtered for `structured_outputs` / `response_format`. Several hardcoded preset IDs (`claude-sonnet-5.5`, `nemotron-3.5-super-vl:free`, etc.) risk being invalid (`BUG-011`).
- **Execution:** Single non-streaming `POST /chat/completions` (`max_tokens: 4000`, no timeout, no retries, no `usage` tracking). Output parsed as JSON and validated sequentially through PoB `whatif`.
- **CSP defense:** `apps/web/public/_headers` enforces `connect-src 'self' https://openrouter.ai`, strongly containing key exfiltration.

---

## 7. Feature Inventory

| Feature | Implementation Files | Status | Known Limitations / Issues |
| :--- | :--- | :--- | :--- |
| PoB Code Import | `ImportBox.tsx`, `journey.tsx`, `host.lua` | **Works** | Raw PoB codes only (no `pobb.in` URLs, no GGG OAuth). Users are trapped after loading a character (`BUG-001`). |
| Example Mode | `example.ts`, `App.tsx`, `PlanPage.tsx` | **Works** | Hardcoded synthetic stats/plan (`source: "example"`). `?example=1` re-triggers unexpectedly (`BUG-014`). |
| Character Analysis | `CharacterPage.tsx`, `fromEngine.ts`, `Compare.tsx` | **Partial** | Shows 9 stats + resistance problems (`RESIST_CAP = 75` hardcoded, `CALC-002`). Real builds lack stat breakdowns (`UX-002`) and drop 4 PoB stats (`CALC-003`). |
| Target Comparison | `TargetPage.tsx`, `DiffPlan.tsx`, `diff.ts` | **Partial** | Side-by-side bars + unranked gem/passive/gear diff. Strips numbers on gear diff (`DATA-001`), hides `<Config>` differences (`CALC-004`). |
| Upgrade Plan & Preview | `PlanPage.tsx`, `StepPlate.tsx`, `journey.tsx` | **Partial** | Sticky compare bars + preview work for single steps. Deep links `?step=` broken (`BUG-002`), `done` wiped on reload (`BUG-003`), multi-step totals sum linearly (`CALC-001`), no deterministic ranking (`UX-002`). |
| Passive Tree Viewer | `TreePage.tsx`, `TreeView.tsx`, `treeData.ts` | **Partial** | Fast WebGL pan/zoom/search. Read-only, excludes ascendancies, mouse-only (`A11Y-003`), WebGL/pointer bugs (`BUG-009`), tooltip clipping (`UI-001`). |
| Gear & Skills Pages | `GearPage.tsx`, `SkillsPage.tsx` | **Works** | Clean cards/pills. Excludes jewels/flasks/charms/swaps (`DATA-001`), only highlights first undone step (`UX-003`). |
| AI Build Advice | `AiPage.tsx`, `AskPanel.tsx`, `src/ai/*` | **Partial** | Single-turn JSON + PoB `whatif` validation. No conversation history (`AI-002`), no research/citations (`AI-005`), incomplete build context (`AI-001`), untested with real OpenRouter keys (`TEST-001`). |
| Build Discovery / Trade | `TargetPage.tsx`, `StepPlate.tsx` | **Stubbed** | Disabled `poe.ninja` button; "Find on trade" opens static trade homepage link. |
| Feedback & Engine Lab | `FeedbackPage.tsx`, `LabPage.tsx` | **Works** | Pre-filled GitHub issue links (`DISCORD_URL = null`). `LabPage` exposed in player nav (`NAV-001`) with callback leak (`BUG-010`). |

---

## 8. Uninspected / Unverified Areas

1. **Live runtime verification against OpenRouter API:** No real OpenRouter API calls were executed during this read-only audit; free/paid model ID availability (`BUG-011`) and live JSON-schema adherence remain unverified (also flagged in `docs/vision-review.md:169`).
2. **Live browser / mobile device profiling:** Performance metrics rely on `tests/golden/out/*/_timings.json` and `docs/m0-report.md`; live browser FPS, mobile Safari RAM limits, and screen reader testing were not executed interactively.
3. **Production Cloudflare deployment & secrets:** Cloudflare account settings, live DNS/headers on `poe2.ritzcar.dev`, and GitHub Actions secret configuration were not inspected.
4. **Upstream PoB2 Lua internals (`vendor/pob2/`):** Treated as a verified black-box calculation engine per repository rules; individual PoE 2 mechanic implementations inside upstream PoB2 were not audited.
