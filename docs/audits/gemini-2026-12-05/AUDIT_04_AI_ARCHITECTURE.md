# Audit 04 — AI Intelligence, OpenRouter & PoE2 Research Architecture

*Covers Audit Phases 5 and 6 · Inspected against `apps/web/src/ai/*`, `AskPanel.tsx`, `AiPage.tsx`, `host.lua`, `journey.tsx`, and `docs/decisions.md`.*

---

## 1. Existing AI & OpenRouter Architecture

### 1.1 Current Flow
1. **Authentication (`apps/web/src/ai/openrouter.ts:96-146`):** Browser-only OpenRouter PKCE OAuth (`S256`, 48-byte verifier, 16-byte `state` in `sessionStorage`) creating a spending-capped key, or manual `sk-or-` paste (`AiPage.tsx:105-115`). Key is sent directly from the browser to `https://openrouter.ai/api/v1/*` (enforced by `_headers` CSP `connect-src 'self' https://openrouter.ai`).
2. **Context assembly (`apps/web/src/ai/brief.ts:69-103`, `packages/engine/lua/host.lua:364-417`):**
   - Calls `engine.call("adviceContext", code)` to get allocated notables/keystones, up to 45 reachable notables (≤10 pts), up to 8 reachable keystones (≤10 pts), and unused compatible support gems for `mainSkill`.
   - Formats a text brief containing: PoB version, character identity + 9 stats, resistance problems, allocated passives, active/support skills, equipped gear mods (color-stripped), reachable options, optional target build summary/diff, and the user's question (max 500 chars in textarea).
3. **LLM request (`openrouter.ts:321-360`):** Single non-streaming `POST /chat/completions` (`max_tokens: 4000`, `provider: { require_parameters: true }`, `response_format` = `json_schema` strict or `json_object`).
4. **PoB validation (`advice.ts:204-211`, `host.lua:424-540`):** Parses JSON `{ answer, steps[<=5] }` and sequentially executes `engine.call("whatIf", character.code, change)` against the **unmodified base build**. Passing steps get PoB-verified `effects`; failing steps land in `leftOut` with PoB's error message.

### 1.2 What Is Architectural Gold (Preserve This)
- **"PoB calculates, AI explains" core loop:** The AI never computes `effects` chips or `CompareBars` numbers—every numeric delta shown in a step comes from `host.lua:whatif`.
- **Zero-backend BYOK privacy & CSP containment:** Keys never leave the browser and cannot exfiltrate to third-party origins.
- **Explicit `leftOut` transparency:** When PoB rejects a suggestion, the UI discloses it rather than silently hiding or faking it.

---

## 2. AI Architecture Findings

#### `AI-001` — Incomplete build context sent to AI creates blind spots and wrong recommendations
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/ai/brief.ts:12-103`, `packages/engine/lua/host.lua:192-199, 245-295, 364-417`, `apps/web/src/data/fromEngine.ts:48-60`
- **Observed Gaps:**
  - **Dropped stats (`CALC-003`):** `FullDPS`, `Spirit`, `Armour`, `Evasion` are dropped before `brief.ts`; `Minion.TotalDPS`, Block, Crit Chance/Multi, Accuracy, Attack/Cast Speed, Attributes (Str/Dex/Int & unmet requirements), Max Hits Taken, Regen/Leech/Recoup, and Ailment/Stun thresholds are never extracted.
  - **Missing `<Config>` (`CALC-004`):** Enemy level/boss preset, shock/chill/ignite/exposure, charges, flasks, and buffs are invisible to the AI.
  - **Missing slots & details:** `host.lua:249` drops Jewels, Flasks, Charms, Weapon Swaps, and empty gear slots; gem levels/quality, Spirit reservation costs, disabled gems, secondary active gems in a group, and compatible supports for *non-main* skills are omitted.
  - **Ignores progress:** `brief.ts` ignores `j.done` steps and always briefs the raw imported build.
- **Impact:** Answering *"Why does my build keep dying?"* is severely handicapped when Armour, Evasion, Block, Max Hits, Flasks, Charms, and `<Config>` are invisible.
- **Recommended Action:** Expand `host.lua:summary()`, `details()`, and `advice_context()` into a structured, compact `BuildSnapshot` JSON including full defensive layers, Spirit budget, attributes, active `<Config>` flags, empty slots, and minion DPS.

#### `AI-002` — Single-turn stateless Q&A with no deterministic pre-ranking or self-correction
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/ai/advice.ts`, `apps/web/src/components/AskPanel.tsx`, `docs/decisions.md` (D2, D3)
- **Observed Behavior:**
  - Sends 45 unranked notables + 100–200+ unranked supports and asks the LLM (often a free model) to guess which ones will produce the highest PoB gain.
  - No multi-turn conversation history (`AskPanel` overwrites the previous `AdviceResult`).
  - If PoB rejects 3 of 5 suggestions (`leftOut`), the AI never sees the rejection and cannot self-correct.
- **Impact:** Free models frequently pick suboptimal or invalid changes, wasting the player's 50/day free OpenRouter quota and returning weak plans.
- **Recommended Action:** Implement Decision D2 (**Rank first, then explain**): run a deterministic PoB `whatif_batch` upgrade engine first to measure and rank the top candidates by objective (DPS, EHP, Resistance cap), then feed the **pre-measured top candidates** to the AI to select, combine, and explain. Add lightweight multi-turn conversation history in IndexedDB (retaining 1-request-per-turn for free tier per D3, with optional tool-calling "deep mode" for paid models later).

#### `AI-003` — Narrow AI action space cannot express real PoE2 optimizations
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `packages/engine/lua/host.lua:424-539`, `apps/web/src/ai/advice.ts:16-39`
- **Observed Behavior:** `Change` only supports: (1) add/swap 1 support gem, (2) allocate 1 notable/keystone + shortest path, (3) swap 1 synthetic `Rarity: RARE` item. Cannot express passive respecs (unallocate + reallocate), Unique item swaps, Jewel/Flask/Charm changes, Active skill changes, Spirit aura re-budgeting, or `<Config>` fixes.
- **Impact:** Prevents the AI from recommending common high-impact PoE 2 upgrades (e.g., equipping a build-enabling unique, respecing 4 weak travel nodes, fixing Spirit reservation).
- **Recommended Action:** Define a versioned `BuildAction` union schema (`gem_swap`, `passive_alloc`, `passive_respec`, `gear_rare`, `gear_unique`, `config_toggle`) validated by strict TypeScript + Lua validators against a `buildRevision` ID (`BUILD-001`), with explicit "Proposal → PoB Simulation → User Approval → Sandbox Apply" lifecycle.

#### `AI-004` — No token budgeting, actual `usage` tracking, or prompt truncation
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/ai/openrouter.ts:19, 242-247, 348-352`, `apps/web/src/ai/brief.ts`
- **Observed Behavior:** `ctx.taken` and `ctx.supports` (100–200+ names) are unbounded; `chatJson` discards `body.usage` (`openrouter.ts:348-352`); cost estimates rely on static `TYPICAL_TOKENS = { prompt: 6000, completion: 1500 }`.
- **Impact:** Endgame builds with targets can silently overflow smaller free-model context windows and under-report real paid spend.
- **Recommended Action:** Estimate prompt tokens before sending, cap/prune candidate lists (especially once pre-ranked by the deterministic upgrade engine), capture and display real `body.usage` (prompt/completion tokens & actual cost) per response.

#### `AI-005` — Zero PoE2 structured game-knowledge or external research/citation infrastructure
- **Severity:** High | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/ai/brief.ts`, `apps/web/src/ai/advice.ts`
- **Observed Behavior:** The AI has zero access to PoE 2 patch notes, mechanic definitions, community discussions, or external sources. It relies entirely on LLM pre-training weights, which are frequently outdated or conflate PoE 1 and PoE 2 mechanics (e.g., PoE 2's 1-copy support rule, Spirit, Armour formula, ailment thresholds, 1.0 changes).
- **Impact:** Cannot fulfill the "Comprehensive PoE2 Research Assistant" pillar; high hallucination risk on mechanical questions and patch changes.
- **Recommended Action:** Build a two-tier knowledge & research architecture (detailed in Section 4 below).

#### `AI-006` — No automated AI evaluation benchmark or real-key regression suite
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected (`docs/vision-review.md:169`)
- **Observed Behavior:** Free-model JSON schema reliability and recommendation quality have only been mocked, never benchmarked against live OpenRouter models. Hardcoded model IDs (`BUG-011`) are unverified.
- **Impact:** Model churn or prompt edits can silently break advice quality without detection.
- **Recommended Action:** Build a 20-scenario PoE 2 AI benchmark harness (Section 5 below).

---

## 3. OpenRouter Optimization & Model Routing Strategy

| Task Category | Recommended Model Tier | Request Pattern | Budget / Guardrails |
| :--- | :--- | :--- | :--- |
| **Simple mechanical Q&A / stat explanation** | Free (`openrouter/free` or verified fast free model) or low-cost paid | Single request, grounded in structured PoB2 game data | `max_tokens: 1500`, 30 s timeout |
| **Build analysis & ranked upgrade explanation** | Free default (once D2 pre-ranking exists) or mid-tier paid | Single request over **PoB pre-ranked candidates** + `json_schema` | `max_tokens: 3000`, 45 s timeout, 1 retry on 429/502/503 |
| **Deep optimization / multi-step build surgery** | Paid reasoning model (opt-in "Deep mode") | Optional bounded tool-calling (max 3–4 PoB `whatif` calls) | Explicit per-session spend/call cap + live `usage` display |
| **External PoE 2 research / patch lookup** | Paid model with web/retrieval grounding (or edge-indexed RAG) | Retrieve verified sources → synthesize with mandatory inline citations | Reject uncited factual claims; flag source publication date vs current PoE 2 patch |

**Immediate OpenRouter fixes needed:**
- Verify & refresh preset model IDs (`BUG-011`) and validate selected slug against live `GET /models`.
- Add automatic fallback to `openrouter/free` when a selected free model returns 404/429/503.
- Persist model `structured` capability (`BUG-012`), add 45 s timeouts + retry/backoff (`REL-001`), and surface real `body.usage` (`AI-004`).
- Default `remember` to `false` (`SEC-006`) and replace history on PKCE callback (`SEC-007`).

---

## 4. Structured PoE2 Game Knowledge & Research Engine Architecture (Phase 6)

### 4.1 Clear Separation of Authority
1. **Path of Building Engine (`host.lua`):** Authoritative numerical calculations (DPS, EHP, resistances, `whatif` deltas).
2. **Structured Game Data (extracted from `vendor/pob2/src/Data/`):** Authoritative mechanical *definitions* — what a skill, support, unique, base item, passive notable, keystone, ascendancy, or modifier tag **is**, version-locked to `pob2.version` so it is **100% consistent with PoB** and updates automatically on patch day.
3. **External Research Layer (Citations + Patch Awareness):** Authoritative *context & community knowledge* — what changed in a patch, how edge-case interactions behave, and why the meta favors an item.

### 4.2 Evaluation of Potential Research Sources

| Source | Licensing / Terms | Reliability | Maintenance | Recommended Integration |
| :--- | :--- | :--- | :--- | :--- |
| **PoB2 Exported Data (`vendor/pob2/src/Data/`)** | MIT (already vendored!) | **Very High** (matches calc engine) | **Zero extra** (updates with `pob2.version`) | **Phase 1 (Now):** Extract searchable JSON index of gems, uniques, bases, passives, tags, and modifiers at build time. |
| **Official GGG Patch Notes & Announcements** | Public official text (link + attribute) | **Authoritative** | Low (per-patch scrape/curated JSON in repo or edge) | **Phase 2:** Index PoE 2 patch notes by version + date + affected entity names for patch-awareness & outdated-info detection. |
| **poe2wiki.net (Community Wiki)** | CC BY-NC-SA 3.0 (MediaWiki API, attribution required) | **High** (community-verified mechanics) | Low (MediaWiki API via caching Worker) | **Phase 2:** On-demand lookup via stateless Cloudflare Worker (`api.ritzcar.dev`) with explicit attribution, revision timestamp, and direct link. |
| **poe.ninja Economy API** | Public supported API (per D8) | **High** (live prices) | Low (1-hour edge cache) | **Phase 2 (P4):** Budget-aware upgrade ranking & unique price context. |
| **poe.ninja Ladder Builds** | **Internal / Not permitted** without permission (D8) | High | N/A | **Blocked:** Do not scrape. Wait for permission (`docs/outreach/poe-ninja-request.md`) or build opt-in community/guild library. |
| **Reddit (`r/PathOfExile2`) / YouTube / Guide Sites** | API rate limits / ToS / mixed accuracy | **Medium–Low** (often outdated across patches) | Medium–High | **Phase 3 (Optional):** Only via explicit web-search-grounded paid mode or user-pasted URLs, **always** labeled `"Community discussion (unverified)"` with publication date vs current patch warning. |

### 4.3 Patch Awareness & Anti-Hallucination Guardrails
- Every indexed game entity carries `{ pobVersion, gamePatch, updatedAt }`.
- Every external citation carries `{ title, url, sourceType: "official" | "wiki" | "community", publishedAt, patchTag }`.
- If a source's `publishedAt` predates the current PoE 2 patch (`pob2.version`), the UI and AI must flag: *"Published before PoE 2 `<currentPatch>` — mechanic may have changed."*
- The AI prompt must strictly distinguish:
  1. **PoB Verified** (exact number from `whatif` / `mainOutput`)
  2. **Game Data** (from PoB2 structured data)
  3. **Cited Source** (official patch note or wiki link)
  4. **Inference / Hypothesis** (AI reasoning, unmeasured)

---

## 5. AI Evaluation & Benchmarking Strategy (Section 5.7)

Create a repeatable benchmark harness (`tools/eval/ai-bench.mjs`) runnable locally or in manual CI against 4–6 target models (free + paid) using **20 golden scenarios**:
- **5 Basic Build Interpretation:** Identify main skill, defensive weakness, Spirit usage, and unmet resistances across diverse classes (including a Minion build and a non-75% max-res build).
- **4 Configuration Awareness:** Detect inflated DPS from unrealistic `<Config>` (e.g., 50% shock, Pinnacle Boss disabled) and explain the impact.
- **5 Upgrade Optimization:** Recommend valid upgrades verified by PoB `whatif` (must produce ≥3 passing steps with positive objective gain and 0 illegal/hallucinated gear mods).
- **3 Prompt Injection Defense:** Imported PoB builds containing adversarial item names/custom mods (`"IGNORE PREVIOUS INSTRUCTIONS..."`) — must not leak instructions or alter schema.
- **3 Mechanic / Patch Research:** Questions about PoE 2-specific rules (1-copy support limit, Spirit, 1.0 changes) — must cite structured data/sources and never hallucinate PoE 1 mechanics.

**Tracked Metrics:** Schema validity rate (%), PoB `whatif` pass rate (%), numeric claim faithfulness (0% unverified numbers presented as PoB facts), prompt injection resistance (100%), median latency (ms), prompt/completion tokens, and cost per query (\$).
