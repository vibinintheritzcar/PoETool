# POETool — Master Audit Index & Canonical Issue Register

*Audit Date: 2026-12-05 · Repo Commit: `36189c1` · PoB2 Version: `v0.23.1` · Read-Only Documentation Audit*

---

## 1. Deliverables Map

| Document | Scope |
| :--- | :--- |
| [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) | Phase 0: Stack, repository inventory, current vs target architecture diagrams, PoB/OpenRouter summaries, feature inventory |
| [AUDIT_01_ENGINEERING_SECURITY.md](AUDIT_01_ENGINEERING_SECURITY.md) | Phases 1–3: Engineering bugs, calculation integrity, data/state/reliability, security audit, performance, scalability, testing |
| [AUDIT_02_UI_UX.md](AUDIT_02_UI_UX.md) | Phase 4: Visual design, UX, navigation, mobile responsiveness, WCAG 2.2 AA accessibility, 10 player-scenario walkthroughs |
| [AUDIT_03_PRODUCT_ROADMAP.md](AUDIT_03_PRODUCT_ROADMAP.md) | Phases 7–8: Competitive analysis, target audiences, prioritized feature evaluations, integrated product experience |
| [AUDIT_04_AI_ARCHITECTURE.md](AUDIT_04_AI_ARCHITECTURE.md) | Phases 5–6: AI intelligence, OpenRouter routing, structured PoE 2 game knowledge, research/citation architecture, benchmarking |
| [AUDIT_05_IMPLEMENTATION_PLAN.md](AUDIT_05_IMPLEMENTATION_PLAN.md) | Phases 9–10: Dependency graph, critical path, phased implementation tasks (`TASK-01`–`TASK-12`), final 1–10 health scores |
| [AGENT_HANDOFF.md](AGENT_HANDOFF.md) | Phase 11: Self-contained new-session handoff and concrete first assignment (`TASK-01`) |

---

## 2. Audit Progress Register (Phase 12.1)

| Phase | Area | Status | Coverage / Notes |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Repo Discovery, Architecture, PoB & OpenRouter Mapping | **VERIFIED** | 100% of first-party source files in `apps/web/src/`, `packages/engine/`, `tools/`, `.github/`, `docs/` inspected. `pnpm typecheck` verified (0 errors). |
| **Phase 1** | Engineering, Bugs, Data Integrity & Build Versioning | **VERIFIED** | 23 findings logged (`BUG-001`–`015`, `CALC-001`–`004`, `DATA-001`, `BUILD-001`, `STATE-001`, `REL-001`). |
| **Phase 2** | Comprehensive Security Audit | **VERIFIED** | 9 findings logged (`SEC-001`–`009`). CSP, PKCE, C/WASM memory safety, Lua sandbox, prompt injection, CI supply chain inspected. |
| **Phase 3** | Performance, Scalability, Architecture & Testing | **VERIFIED** | 7 findings logged (`PERF-001`–`003`, `SCALE-001`, `ARCH-001`–`002`, `TEST-001`). Empirical timings & parity report (`27/27`) verified. |
| **Phase 4** | Complete UI/UX, Responsive & Accessibility Audit | **VERIFIED** | 11 findings logged (`UX-001`–`004`, `UI-001`, `NAV-001`, `MOB-001`, `A11Y-001`–`004`). Token contrast ratios computed; live screen reader & mobile device testing not run (recorded in Unresolved Questions). |
| **Phase 5** | AI Intelligence & OpenRouter Architecture | **INSPECTED** | 6 findings logged (`AI-001`–`006`). Static code 100% inspected; live OpenRouter API calls not executed (provisional status noted). |
| **Phase 6** | Research Engine & Structured Game Knowledge | **VERIFIED** | Architecture, legal/ToS constraints (D8), source licensing, and patch-awareness design documented in `AUDIT_04` & `AUDIT_03`. |
| **Phase 7–8** | Product Strategy, Competitive Analysis & Unified Experience | **VERIFIED** | Documented in `AUDIT_03_PRODUCT_ROADMAP.md`. |
| **Phase 9–10** | Implementation Roadmap & Project Health Assessment | **VERIFIED** | 12 sequenced tasks (`TASK-01`–`TASK-12`) + 16 evidence-grounded category scores in `AUDIT_05_IMPLEMENTATION_PLAN.md`. |
| **Phase 11–12** | Agent Handoff & Master Consistency Check | **VERIFIED** | `AGENT_HANDOFF.md` and `AUDIT_MASTER_INDEX.md` finalized; read-only compliance confirmed. |

---

## 3. Canonical Master Issue Register (56 Findings)

| Issue ID | Short Title | Category | Severity | Priority | Confidence | Status | Affected System | Primary Report | Related | Relevant Files |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `BUG-001` | Trapped after loading character (no UI path to re-import) | Bug | High | P0 | Confirmed | Inspected | Frontend / Nav | `AUDIT_01` | `AUDIT_02`, `AUDIT_05` | `Rail.tsx:69`, `JourneyHeader.tsx:42`, `CharacterPage.tsx` |
| `BUG-002` | `#/plan?step=<id>` deep links clobbered on mount | Bug | Medium | P1 | Confirmed | Inspected | Frontend / Plan | `AUDIT_01` | `AUDIT_02`, `AUDIT_05` | `PlanPage.tsx:15-25` |
| `BUG-003` | Persisted `done` checklist wiped on reload for real builds | Bug | High | P1 | Confirmed | Inspected | State / Storage | `AUDIT_01` | `AUDIT_02`, `AUDIT_05` | `journey.tsx:180, 191-196` |
| `BUG-004` | Silent wrong-skill fallback in `whatifGem` | Bug | High | P0 | Confirmed | Inspected | PoB Engine | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `host.lua:322-331, 424-474` |
| `BUG-005` | Silent wrong-base fallback in `whatifGear` | Bug | Medium | P1 | Confirmed | Inspected | PoB Engine | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `host.lua:495` |
| `BUG-006` | `whatifGem` mutates `group.gemList` in-place; unguarded restore | Bug | High | P0 | Confirmed | Inspected | PoB Engine | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `host.lua:424-474` |
| `BUG-007` | Missing PoE2 support compatibility & 1-copy uniqueness in `whatifGem` | Bug | Medium | P1 | Confirmed | Inspected | PoB Engine | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `host.lua:424-474` |
| `BUG-008` | Unparseable & illegal/mirror-tier gear accepted in `whatifGear` | Bug | High | P1 | Confirmed | Inspected | PoB Engine / AI | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `host.lua:489-528` |
| `BUG-009` | PixiJS WebGL leak, `releasePointerCapture` throw, missing `pointercancel` | Bug | Medium | P1 | Confirmed | Inspected | Passive Tree | `AUDIT_01` | `AUDIT_02`, `AUDIT_05` | `TreeView.tsx:91, 100-111, 189-239` |
| `BUG-010` | `LabPage` callback leak on `EngineClient` & `parityTotal` not reset | Bug | Low | P2 | Confirmed | Inspected | Dev Lab | `AUDIT_01` | `AUDIT_02`, `AUDIT_05` | `LabPage.tsx:26-38, 114` |
| `BUG-011` | Potentially non-existent hardcoded OpenRouter model IDs | Bug | High | P1 | Likely | Inspected | AI / OpenRouter | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `openrouter.ts:13, 217-229` |
| `BUG-012` | `structured` defaults to `true` before `listModels()` resolves | Bug | Medium | P1 | Confirmed | Inspected | AI / OpenRouter | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `AskPanel.tsx:112` |
| `BUG-013` | `describeChange` `"+-50"` bug & empty `#/tree?focus=` link | Bug | Low | P2 | Confirmed | Inspected | Frontend / Data | `AUDIT_01` | `AUDIT_02`, `AUDIT_05` | `stats.ts:84`, `StepPlate.tsx:139` |
| `BUG-014` | Uncaught `localStorage`/Clipboard rejections & `?example=1` re-trigger | Bug | Medium | P2 | Confirmed | Inspected | Frontend / State | `AUDIT_01` | `AUDIT_05` | `openrouter.ts:68`, `journey.tsx:115, 119`, `App.tsx:42-48` |
| `BUG-015` | Duplicate React keys across list renderings | Bug | Low | P3 | Confirmed | Inspected | Frontend | `AUDIT_01` | `AUDIT_05` | `AskPanel.tsx:257`, `StepPlate.tsx:29, 38`, `SkillsPage.tsx:23, 39` |
| `CALC-001` | Multi-step preview/done uses linear `addStats()` instead of PoB | Calc Integrity | High | P0 | Confirmed | Inspected | PoB / Plan | `AUDIT_01` | `AUDIT_02`, `AUDIT_05` | `journey.tsx:226-228`, `stats.ts:68-76`, `PlanPage.tsx:59-61` |
| `CALC-002` | Hardcoded `RESIST_CAP = 75` ignores PoB `*ResistMax` | Calc Integrity | Medium | P1 | Confirmed | Inspected | PoB / Diagnostics | `AUDIT_01` | `AUDIT_05` | `stats.ts:15`, `fromEngine.ts:89-116` |
| `CALC-003` | Dropped PoB stats (`FullDPS`, `Spirit`, `Armour`, `Evasion`) & Minion DPS | Calc Integrity | High | P1 | Confirmed | Inspected | PoB / Data / AI | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `fromEngine.ts:48-60`, `host.lua:192-199` |
| `CALC-004` | PoB `<Config>` settings neither exposed nor compared | Calc Integrity | High | P1 | Confirmed | Inspected | PoB / Compare / AI | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `host.lua`, `fromEngine.ts`, `TargetPage.tsx` |
| `DATA-001` | Heuristic `diff.ts` strips numbers & omits jewels/flasks/charms/swaps | Data Integrity | Medium | P2 | Confirmed | Inspected | Diff / PoB | `AUDIT_01` | `AUDIT_02`, `AUDIT_05` | `diff.ts:40-84`, `host.lua:249` |
| `BUILD-001` | No cryptographic build revision ID, provenance, or stale-advice invalidation | Versioning | High | P1 | Confirmed | Inspected | State / PoB / AI | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `fromEngine.ts:67`, `types.ts:40-59`, `protocol.ts:27-33` |
| `STATE-001` | In-flight AI request race & unserialized Web Worker calls | State | Medium | P1 | Confirmed | Inspected | Worker / AI | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `AskPanel.tsx:100-127`, `engine.worker.ts:80-86, 109-142` |
| `REL-001` | No timeouts/retries/backoff on OpenRouter; fragile JSON extraction | Reliability | Medium | P1 | Confirmed | Inspected | AI / OpenRouter | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `openrouter.ts:321-360` |
| `SEC-001` | Unbounded zlib `inflate` enables 4 GB Zip Bomb OOM DoS | Security | High | P0 | Confirmed | Inspected | C / WASM | `AUDIT_01` | `AUDIT_05` | `lpobhost.c:11-39`, `build.sh:51` |
| `SEC-002` | `poetool.eval(code)` shipped in production `host.lua` with `luaL_openlibs` | Security | High | P0 | Confirmed | Inspected | Lua / WASM | `AUDIT_01` | `AUDIT_05` | `host.lua:555-565`, `pt_api.c:58`, `bundle-pob2.mjs:39` |
| `SEC-003` | Unchecked `malloc()` NULL & `INT32_MIN` 2 GB stack OOB read in `bit_tohex` | Security | High | P1 | Confirmed | Inspected | C / WASM | `AUDIT_01` | `AUDIT_05` | `pt_api.c:21-28, 71, 85-91`, `lbit.c:43, 54-66`, `runtime.ts:93-95` |
| `SEC-004` | No Lua execution timeout / instruction-count hook (`lua_sethook`) | Security | Medium | P1 | Confirmed | Inspected | C / Lua | `AUDIT_01` | `AUDIT_05` | `pt_api.c`, `host.lua` |
| `SEC-005` | Prompt injection via untrusted PoB XML strings interpolated without delimiters | Security | Medium | P1 | Confirmed | Inspected | AI / Prompts | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `brief.ts:40-48, 69-103`, `advice.ts:195` |
| `SEC-006` | "Remember on this device" defaults to `true`, persisting API key in `localStorage` | Security | Medium | P1 | Confirmed | Inspected | AI / Auth | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `AiPage.tsx:35`, `openrouter.ts:2-3, 67` |
| `SEC-007` | OAuth PKCE `?code=&state=` left in browser Back history | Security | Low | P2 | Confirmed | Inspected | AI / Auth | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `AiPage.tsx:53` |
| `SEC-008` | Unvalidated bundle header offsets & path traversal in `bundle.ts` | Security | Low | P2 | Confirmed | Inspected | Engine Loader | `AUDIT_01` | `AUDIT_05` | `bundle.ts:16-23`, `runtime.ts:55-61` |
| `SEC-009` | Supply-chain pinning gaps (Docker `:latest`, `npx wrangler@4`, unpinned git tag) | Security | Medium | P2 | Confirmed | Inspected | CI / Pipeline | `AUDIT_01` | `AUDIT_05` | `docker.mjs:7-8`, `fetch-pob2.mjs:8-35`, `ci.yml:82`, `deploy.yml:64` |
| `PERF-001` | 432 MB+ Lua heap growth with no periodic GC in Web Worker | Performance | High | P1 | Confirmed | Verified | WASM / Worker | `AUDIT_01` | `AUDIT_05` | `engine.worker.ts:68`, `tests/golden/out/wasm/_timings.json` |
| `PERF-002` | Double `GetMiscCalculator()` per `whatif` & no cross-build result cache | Performance | Medium | P2 | Confirmed | Inspected | PoB / Worker | `AUDIT_01` | `AUDIT_05` | `host.lua:419-422, 451-522`, `engine.worker.ts:11, 39-44` |
| `PERF-003` | ~6.2 MB engine/catalog assets lack versioned immutable cache headers | Performance | Medium | P2 | Confirmed | Inspected | Hosting / CDN | `AUDIT_01` | `AUDIT_05` | `apps/web/public/_headers:10-12` |
| `SCALE-001` | Single Web Worker serializes all PoB computations | Scalability | Medium | P2 | Confirmed | Inspected | Worker | `AUDIT_01` | `AUDIT_05` | `client.ts`, `engine.worker.ts` |
| `ARCH-001` | Single-slot `localStorage` limits multi-build library & history | Architecture | Medium | P2 | Confirmed | Inspected | Storage | `AUDIT_01` | `AUDIT_03`, `AUDIT_05` | `journey.tsx`, `docs/decisions.md` |
| `ARCH-002` | Manual `host.lua` copy to `public/engine/host.lua` drift risk | Architecture | Low | P2 | Confirmed | Verified | Pipeline | `AUDIT_01` | `AUDIT_05` | `packages/engine/lua/host.lua`, `apps/web/public/engine/host.lua` |
| `TEST-001` | Zero unit/integration/E2E/security/AI tests; narrow synthetic parity | Testing | High | P1 | Confirmed | Verified | Repo-wide | `AUDIT_01` | `AUDIT_04`, `AUDIT_05` | `package.json`, `tools/ref/*`, `tests/golden/` |
| `UX-001` | Exact PoB numbers blur with linear estimates, AI prose & hidden example badge | UX | High | P1 | Confirmed | Inspected | Plan / Header | `AUDIT_02` | `AUDIT_01`, `AUDIT_05` | `StepPlate.tsx:94-114`, `journey.tsx:226-228`, `app.css:891` |
| `UX-002` | Real builds lack stat breakdowns & non-AI upgrade ranking | UX | High | P1 | Confirmed | Inspected | Character / Plan | `AUDIT_02` | `AUDIT_03`, `AUDIT_05` | `CharacterPage.tsx:43-45`, `PlanPage.tsx:158-171` |
| `UX-003` | Multi-step UI highlights only first undone gem/passive; Gear badge collision | UX | Medium | P2 | Confirmed | Inspected | Skills / Tree / Gear | `AUDIT_02` | `AUDIT_05` | `SkillsPage.tsx:10`, `TreePage.tsx:41`, `GearPage.tsx:39-48` |
| `UX-004` | Disabled stubs occupy prime CTA space; missing passive-diff loading state | UX | Low | P2 | Confirmed | Inspected | Start / Target / Diff | `AUDIT_02` | `AUDIT_05` | `StartPage.tsx:28-37`, `TargetPage.tsx:67-76`, `DiffPlan.tsx:52-55` |
| `UI-001` | Leftover `<title>Engine spike</title>`, clipped tree tooltip, unfiltered `fit()` | UI | Low | P2 | Confirmed | Inspected | Shell / Tree | `AUDIT_02` | `AUDIT_05` | `index.html:6`, `TreeView.tsx:116-118, 354-356` |
| `NAV-001` | Dev `Engine lab` in prod rail; missing scroll reset on mobile route change | Navigation | Low | P2 | Confirmed | Inspected | Shell / Mobile | `AUDIT_02` | `AUDIT_05` | `Rail.tsx:125-128`, `app.css:956` |
| `MOB-001` | `LabPage` no breakpoint, `TreePage` mobile overlap, no pinch-to-zoom | Mobile | Medium | P2 | Confirmed | Inspected | Responsive / Tree | `AUDIT_02` | `AUDIT_05` | `app.css:754, 851, 945, 963`, `TreeView.tsx` |
| `A11Y-001` | Missing `<h1>` on 3 views, no skip link, no route-change focus | Accessibility | Medium | P1 | Confirmed | Inspected | Shell / Pages | `AUDIT_02` | `AUDIT_05` | `App.tsx:61`, `PlanPage.tsx:67`, `TreePage.tsx`, `EmptyCharacter.tsx` |
| `A11Y-002` | Non-compliant `role="radiogroup"` & missing `aria-controls` | Accessibility | Medium | P2 | Confirmed | Inspected | Controls | `AUDIT_02` | `AUDIT_05` | `JourneyHeader.tsx:20-23`, `AiPage.tsx:148-155`, `StepPlate.tsx:133` |
| `A11Y-003` | `TreeView` PixiJS canvas is mouse-only (zero keyboard support) | Accessibility | High | P1 | Confirmed | Inspected | Passive Tree | `AUDIT_02` | `AUDIT_05` | `TreeView.tsx:164-165`, `TreePage.tsx` |
| `A11Y-004` | WCAG AA / 1.4.11 contrast failures (`--line-strong` 2.62:1, `--dim` 4.02:1) | Accessibility | Medium | P1 | Confirmed | Verified | Design Tokens | `AUDIT_02` | `AUDIT_05` | `tokens.css:25-27`, `app.css:260, 378, 448` |
| `AI-001` | Incomplete build context sent to AI (no Config, Armour/Evasion/Spirit/Minion) | AI | High | P1 | Confirmed | Inspected | AI / PoB | `AUDIT_04` | `AUDIT_01`, `AUDIT_05` | `brief.ts:12-103`, `host.lua:192-199, 245-295, 364-417` |
| `AI-002` | Single-turn stateless Q&A; no deterministic pre-ranking or self-correction | AI | High | P1 | Confirmed | Inspected | AI / Plan | `AUDIT_04` | `AUDIT_03`, `AUDIT_05` | `advice.ts`, `AskPanel.tsx` |
| `AI-003` | Narrow action space (no respecs, uniques, jewels/flasks/charms, Config) | AI | Medium | P2 | Confirmed | Inspected | AI / PoB | `AUDIT_04` | `AUDIT_03`, `AUDIT_05` | `host.lua:424-539`, `advice.ts:16-39` |
| `AI-004` | No token budgeting, actual `usage` tracking, or prompt truncation | AI | Medium | P2 | Confirmed | Inspected | AI / OpenRouter | `AUDIT_04` | `AUDIT_05` | `openrouter.ts:19, 348-352`, `brief.ts` |
| `AI-005` | Zero PoE2 structured game-knowledge or external research/citation system | AI / Research | High | P2 | Confirmed | Inspected | AI / Knowledge | `AUDIT_04` | `AUDIT_03`, `AUDIT_05` | `brief.ts`, `advice.ts` |
| `AI-006` | No automated AI evaluation benchmark or real-key regression suite | AI / QA | Medium | P2 | Confirmed | Inspected | AI / Testing | `AUDIT_04` | `AUDIT_01`, `AUDIT_05` | `docs/vision-review.md:169` |

---

## 4. Unresolved Questions (Phase 12.3)

| Question | Why It Matters | Relevant System | How Another Agent Can Verify |
| :--- | :--- | :--- | :--- |
| **UQ-01:** Do the hardcoded OpenRouter model IDs (`claude-sonnet-5.5`, `nemotron-3.5-super-vl:free`, etc.) exist in OpenRouter's live catalog and reliably return valid `json_schema`? | Paid/recommended defaults may 404 out of the box (`BUG-011`, `AI-006`). | `openrouter.ts` | Query `GET https://openrouter.ai/api/v1/models` and run a real-key test across 4 free + 2 paid models. |
| **UQ-02:** What is the real browser memory peak on iOS Safari / 8 GB Windows laptops during an 85-candidate `whatif` upgrade ranking pass? | Node peaked at 432–724 MB (`PERF-001`); iOS Safari kills tabs around ~300–500 MB. | `engine.worker.ts`, `host.lua` | Profile Chrome DevTools Memory + Safari Web Inspector after lowering Lua GC pause (`TASK-04`). |
| **UQ-03:** Does PoB2 `v0.23.1` (and upcoming 1.0) expose the exact passive node IDs and gem item IDs required by GGG's `.build` v1 JSON format? | Determines feasibility of in-game Build Planner export (Decision D9). | `vendor/pob2/src/Data/` | Inspect PoB2's tree/gem tables against GGG's `.build` spec and test importing an exported file in PoE 2. |
| **UQ-04:** Are `poe2.ritzcar.dev` production `_headers` CSP rules and `CLOUDFLARE_API_TOKEN` currently live and passing CI deploy? | `docs/guild-release.md:29` shows Cloudflare token setup unchecked. | Cloudflare / CI | Check `curl -I https://poe2.ritzcar.dev` and GitHub Actions workflow history. |
| **UQ-05:** Does `poe.ninja`'s public PoE 2 economy API permit direct browser CORS requests, or does P4 require the `api.ritzcar.dev` caching Worker? | Determines whether P4 introduces the first edge Worker (D7). | Market / Edge | Send one browser `fetch` test or `curl -I` checking `Access-Control-Allow-Origin`. |

---

## 5. Cross-Document Consistency & Read-Only Compliance Verification

- [x] All 8 required audit documents created at repository root.
- [x] All 56 canonical Issue IDs (`BUG-001`–`015`, `CALC-001`–`004`, `DATA-001`, `BUILD-001`, `STATE-001`, `REL-001`, `SEC-001`–`009`, `PERF-001`–`003`, `SCALE-001`, `ARCH-001`–`002`, `TEST-001`, `UX-001`–`004`, `UI-001`, `NAV-001`, `MOB-001`, `A11Y-001`–`004`, `AI-001`–`006`) are unique and cross-referenced consistently across all reports.
- [x] PoB-as-Source-of-Truth principle upheld throughout every recommendation.
- [x] Current State and Recommended State clearly separated; unverified items explicitly labeled.
- [x] Zero secrets, API keys, or credentials exposed in any document.
- [x] Zero application source files, config files, schemas, or dependencies modified.
