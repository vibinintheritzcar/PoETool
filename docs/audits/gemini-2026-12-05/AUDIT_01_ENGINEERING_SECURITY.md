# Audit 01 — Engineering, Security, Performance, Architecture & Testing

*Covers Audit Phases 1, 2, and 3 · Evidence-based read-only audit of the repository at commit `36189c1`*

---

## 1. Engineering, Bug, Data Integrity & Calculation Integrity Audit (Phase 1)

### 1.1 Critical & High-Impact Bugs

#### `BUG-001` — Users are trapped after loading any character (No UI path back to Start / Re-import)
- **Severity:** High | **Priority:** P0 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/components/Rail.tsx:69`, `apps/web/src/components/JourneyHeader.tsx:42`, `apps/web/src/pages/CharacterPage.tsx`
- **Observed Behavior:** Once `j.character` is populated (either via PoB paste or "Try the example"), the sidebar brand link routes to `href(j.character ? "character" : "start")` (`Rail.tsx:69`), the header character chip routes to `#/character` (`JourneyHeader.tsx:42`), and `CharacterPage` provides **no "Change character" or "Import new build" control** (unlike `TargetPage.tsx:105` which has "Change target").
- **Impact:** Any player who tries the example first or wants to import an updated PoB code cannot switch characters without manually typing `#/start` in the address bar or clearing `localStorage`.
- **Recommended Action:** Add a "Change character" button on `CharacterPage` (and/or in `JourneyHeader`) that opens `ImportBox` or navigates to `#/start`, mirroring `TargetPage.tsx:105-107`.

#### `BUG-002` — Deep links to `#/plan?step=<id>` are immediately clobbered on mount
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/pages/PlanPage.tsx:15-25`
- **Observed Behavior:** `chosen` initializes from `focusStep` (`L16`), `useEffect` (`L18-20`) syncs `chosen` to `focusStep`, and then `useEffect(() => { setOpen(undefined); }, [j.advice?.at])` (`L23-25`) **unconditionally runs on initial mount**, resetting `chosen` to `undefined` (`j.nextStepId`).
- **Impact:** Every cross-page deep link ("See the fix" on `CharacterPage.tsx:87`, "Replace in step N" on `GearPage.tsx:40`, "Swap in step N" on `SkillsPage.tsx:43`, "Back to the plan" on `TreePage.tsx:104`) opens the wrong step.
- **Recommended Action:** Track the previous `j.advice?.at` in a `useRef` and call `setOpen(undefined)` only when `j.advice?.at` actually changes after mount.

#### `BUG-003` — Persisted `done` checklist is wiped on every page reload for real characters
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/state/journey.tsx:180, 191-196`
- **Observed Behavior:** On startup, `JourneyProvider` hydrates saved `done` IDs from `localStorage`, then re-imports the saved character PoB code via `importCode("character", s.code)` (`L192`). Line 180 unconditionally executes `if (role === "character") setDone([]);`, erasing the user's progress on every refresh.
- **Impact:** Complete loss of user checklist state on reload for all real characters.
- **Recommended Action:** Pass `{ preserveDone: true }` during initial startup hydration in `journey.tsx:191-196`, and only clear `done` when a *different* character code is imported.

#### `BUG-004` — Silent wrong-skill fallback in `whatifGem`
- **Severity:** High | **Priority:** P0 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `packages/engine/lua/host.lua:322-331, 424-474`
- **Observed Behavior:** `findGroup(skill)` falls back to `mainSocketGroup()` if `change.skill` is not found (`L330`). When the AI proposes a support gem for a secondary skill with a slight name mismatch, PoB silently tests it on the main skill instead of rejecting it.
- **Impact:** Misleading PoB calculation attributed to the wrong skill group; violates calculation integrity.
- **Recommended Action:** Return `nil` from `findGroup` when `skill` is non-empty and unmatched, and fail `whatifGem` with an explicit error (`"Skill group '<name>' not found"`).

#### `BUG-005` — Silent wrong-base fallback in `whatifGear`
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `packages/engine/lua/host.lua:495`
- **Observed Behavior:** If `change.base` is unrecognized or hallucinated by the AI, `whatifGear` silently falls back to `current.baseName` rather than rejecting the invalid base type.
- **Impact:** AI can claim a base-type upgrade while PoB silently evaluates the old base.
- **Recommended Action:** Validate `change.base` against `build.data.itemBases` when provided and return an error if unknown.

#### `BUG-006` — `whatifGem` mutates `group.gemList` in-place with unguarded restore & wrong `ProcessGemLevel` order
- **Severity:** High | **Priority:** P0 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `packages/engine/lua/host.lua:424-474`
- **Observed Behavior:** Unlike `whatifPassive`/`whatifGear` (which use non-mutating `GetMiscCalculator()` overrides), `whatifGem` mutates `group.gemList` in-place (`L452, L457`), calls `ProcessSocketGroup(group)` (`L460`) *before* `ProcessGemLevel(added.gemData)` (`L461`), hardcodes `quality = 0` (`L455`), and restores `group.gemList` with a final `ProcessSocketGroup(group)` (`L471`) **outside `pcall`**.
- **Impact:** (1) An error at `L471` leaves the loaded Lua build state permanently corrupted while `engine.worker.ts` still believes `loadedCode` is clean; (2) `ProcessGemLevel` running after `ProcessSocketGroup` can evaluate the support at the wrong level until reprocessed.
- **Recommended Action:** Compute `ProcessGemLevel` before `ProcessSocketGroup`, wrap restoration in `pcall` (invalidating `loadedCode` on restore failure), or evaluate via PoB's non-mutating `calcsTab:GetMiscCalculator` override mechanism if supported.

#### `BUG-007` — Missing PoE2 support-gem compatibility & 1-copy uniqueness validation in `whatifGem`
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `packages/engine/lua/host.lua:424-474`
- **Observed Behavior:** `advice_context()` enforces PoE 2's 1-copy-per-support rule and `canGrantedEffectSupportActiveSkill` (`L385-398`), but `whatifGem` does **not**. An AI suggestion violating either rule passes `whatifGem` and displays as `"No gain measured"` instead of being rejected.
- **Impact:** Invalid PoE 2 gem configurations can appear as valid plan steps.
- **Recommended Action:** Enforce both `canGrantedEffectSupportActiveSkill` and cross-group support uniqueness in `whatifGem` (allowing replacement when `change.remove` frees the support).

#### `BUG-008` — Unparseable & impossible/mirror-tier gear accepted in `whatifGear`
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `packages/engine/lua/host.lua:489-528`
- **Observed Behavior:** `whatifGear` constructs a `Rarity: RARE` item from arbitrary AI-supplied `mods` with zero validation of affix count (max 6), prefix/suffix slots, item level, mod pool legality, or tier ranges. Furthermore, if 100% of mods fail to parse (`unknown`), `whatifGear` still succeeds.
- **Impact:** AI can hallucinate illegal items (e.g., `+5000 to maximum Life`, 10 prefixes) and PoB will calculate and display them as authoritative upgrades.
- **Recommended Action:** Reject `whatifGear` when all mods are `unknown`, cap explicit mods at 6, and add a PoB/data-backed legality & tier sanity check (or flag synthetic rare items as "Simulated stat target, not a verified item roll").

#### `BUG-009` — PixiJS WebGL context leak, unhandled `releasePointerCapture`, missing `pointercancel`, unmounted state update
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/tree/TreeView.tsx:91, 100-111, 189-209, 220-239, 300-303, 364`
- **Observed Behavior:**
  1. `Promise.all([loadTreeData(), appInit()])` (`L100-111`): if `loadTreeData()` rejects after `a.init()` succeeds, `created` is never assigned and `app.destroy()` is never called — permanently leaking the WebGL context, ticker, and `ResizeObserver`.
  2. `canvas.releasePointerCapture(e.pointerId)` (`L208`) is called without `canvas.hasPointerCapture(e.pointerId)` (throws `DOMException` if pointerdown began outside canvas).
  3. No `pointercancel` listener: interrupted touch/OS gestures stick the canvas in drag mode.
  4. `.catch((err) => setError(...))` (`L233`) lacks a `if (!disposed)` guard.
  5. `new Set(planned ?? [])` allocates on every hover re-render (`L91`), and framing key `${ids.length}:${ids[0]}:${ids[ids.length - 1]}` (`L301`) can collide.
- **Impact:** WebGL context exhaustion on error/remount, console exceptions, stuck tree dragging.
- **Recommended Action:** Track `app` reference outside `Promise.all` for guaranteed cleanup, guard `hasPointerCapture` + add `pointercancel`, guard `disposed` in `.catch`, memoize `planned`/`allocated` Sets.

#### `BUG-010` — `LabPage` callback leak on singleton `EngineClient` & `parityTotal` not reset
- **Severity:** Low | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/pages/LabPage.tsx:26-38, 114`
- **Observed Behavior:** `engine.onParityProgress` is attached without a `live` guard and never cleared on unmount; `parityTotal` is not reset to `0` on re-runs.
- **Impact:** Memory leak and state updates on unmounted component if navigating away during parity run.
- **Recommended Action:** Clear `engine.onParityProgress = undefined` in cleanup and reset `parityTotal` at start of `runParity`.

#### `BUG-011` — Potentially non-existent default OpenRouter model IDs
- **Severity:** High | **Priority:** P1 | **Confidence:** Likely Problem (live API unverified) | **Verification:** Inspected
- **Location:** `apps/web/src/ai/openrouter.ts:13, 217-229`
- **Observed Behavior:** Hardcodes `anthropic/claude-sonnet-5.5`, `anthropic/claude-haiku-5.5`, `anthropic/claude-opus-5.5`, `nvidia/nemotron-3.5-super-vl:free`, `baidu/ernie-5.5-flash-preview:free`. If absent from OpenRouter's live catalog, `AiPage` displays `(not available now)` while `AskPanel` still submits requests to them.
- **Impact:** Paid/recommended AI queries fail with HTTP 404/400 out of the box if those slugs don't exist on OpenRouter.
- **Recommended Action:** Verify slugs against live `GET https://openrouter.ai/api/v1/models`, validate selected model against the live catalog before submitting, and implement automatic fallback to `openrouter/free` or a verified working model.

#### `BUG-012` — `structured` defaults to `true` before `listModels()` resolves
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/components/AskPanel.tsx:112`
- **Observed Behavior:** `structured: model?.structured ?? true` sends `json_schema` + `require_parameters: true` if the user submits a question before `listModels()` completes (or if it fails).
- **Impact:** Models that only support `json_object` fail with 400/404.
- **Recommended Action:** Await `listModels()` (with fallback to `structured: false`) or persist the selected model's `structured` capability alongside `freeModel`/`paidModel`.

#### `BUG-013` — `describeChange` signs bug (`"+-50"`) & broken tree focus link
- **Severity:** Low | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/data/stats.ts:84`, `apps/web/src/components/StepPlate.tsx:139`
- **Observed Behavior:** `describeChange(0, -50)` outputs `"+-50"`. `StepPlate` generates `#/tree?focus=` when `step.passiveTarget` is `undefined`.
- **Impact:** Visual polish bug and empty query parameter link.
- **Recommended Action:** Fix sign check in `describeChange` and omit `?focus=` when `passiveTarget` is undefined.

#### `BUG-014` — Uncaught `localStorage`/Clipboard rejections & `?example=1` re-trigger
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/ai/openrouter.ts:68`, `apps/web/src/state/journey.tsx:115, 119`, `apps/web/src/components/JourneyHeader.tsx:33-38`, `apps/web/src/pages/FeedbackPage.tsx:44-49`, `apps/web/src/App.tsx:42-48`
- **Observed Behavior:** `localStorage.setItem` and `navigator.clipboard.writeText` lack `try/catch` (crash in private browsing/quota exceeded/non-secure contexts); `App.tsx:42-48` depends on `[wantsExample, j]`, causing `?example=1` to reload the example on unrelated state changes.
- **Impact:** Unhandled runtime exceptions in restricted browsers; sticky example mode.
- **Recommended Action:** Wrap storage/clipboard calls in `try/catch` with user feedback; run `?example=1` hydration once via a ref and strip the query param.

#### `BUG-015` — Duplicate React keys across list renderings
- **Severity:** Low | **Priority:** P3 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `AskPanel.tsx:257` (`l.title`), `StepPlate.tsx:29, 38` (`p.name`, `l`), `CharacterPage.tsx:35` (`line.label`), `SkillsPage.tsx:23, 39` (`g.skill`, `s`), `DiffPlan.tsx:93` (`c.skill`)
- **Observed Behavior:** Non-unique text strings are used as React `key`s (e.g., duplicate mod lines, duplicate active skill groups, duplicate left-out titles).
- **Impact:** React reconciliation warnings and subtle UI state glitches.
- **Recommended Action:** Append stable index suffixes (e.g., `${g.skill}-${idx}`).

---

### 1.2 Calculation Integrity, Data Integrity, State & Reliability

#### `CALC-001` — Multi-step "Mark as done" & preview use linear `addStats()` instead of PoB recalculation
- **Severity:** High | **Priority:** P0 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/state/journey.tsx:226-228`, `apps/web/src/data/stats.ts:68-76`, `apps/web/src/pages/PlanPage.tsx:59-61`
- **Observed Behavior:** Each AI step is measured independently against the unmodified base build (`advice.ts:204-211`). When a player marks multiple steps done or previews a step after completing another, `journey.tsx:226-228` computes `addStats(character.stats, ...doneSteps.map(s => s.effects))` — linearly summing DPS, EHP, and resistances. Additionally, `PlanPage.tsx:59-61` (`beforeFor(i)`) only sums steps *before* index `i`, disagreeing with `j.current` when steps are checked out of order.
- **Impact:** Directly violates the non-negotiable PoB Source-of-Truth principle. In PoE 2, multiplicative DPS scaling, EHP, resistance caps, and overlapping slot/skill swaps do **not** compose linearly. Users see fabricated combined numbers presented as exact PoB outputs.
- **Recommended Action:** Implement a sandboxed cumulative change stack in `host.lua` (`apply_changes` / `whatif_batch`) so combined steps are recalculated by PoB2. Until built, explicitly badge multi-step totals as estimates (or restrict live preview to single uncombined steps).

#### `CALC-002` — Hardcoded `RESIST_CAP = 75` ignores PoB's actual max resistances
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/data/stats.ts:15`, `apps/web/src/data/fromEngine.ts:89-116`
- **Observed Behavior:** `problemsFor()` compares `FireResist`/`ColdResist`/`LightningResist` against hardcoded `75` instead of reading `FireResistMax`/`ColdResistMax`/`LightningResistMax` from PoB's `mainOutput`.
- **Impact:** Builds with `+max res` (e.g., Smith of Kitava, tree notables, uniques) or PoE 2 1.0 cap changes are misdiagnosed.
- **Recommended Action:** Export `FireResistMax`, `ColdResistMax`, `LightningResistMax`, `ChaosResistMax` in `host.lua:SUMMARY_KEYS` and use them in `problemsFor()` and `ResistanceBudget`.

#### `CALC-003` — Dropped PoB stats (`FullDPS`, `Spirit`, `Armour`, `Evasion`) & Minion DPS blind spot
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/data/fromEngine.ts:48-60`, `packages/engine/lua/host.lua:192-199`
- **Observed Behavior:** `host.lua` exports `FullDPS`, `Spirit`, `Armour`, and `Evasion` in `SUMMARY_KEYS`, but `statsFromEngine()` silently drops all four. Neither `host.lua:summary()` nor `statsFromEngine()` checks `output.Minion.TotalDPS` (unlike `tools/ref/gen-corpus.lua:173-176`).
- **Impact:** Pure minion builds can show `0` DPS; players and the AI cannot see Armour, Evasion, Spirit, or Full DPS.
- **Recommended Action:** Preserve all `SUMMARY_KEYS` in `Stats`, add `Minion.TotalDPS` fallback matching PoB's display priority, and expose defensive layers (block, crit, attributes, max hits, regen).

#### `CALC-004` — PoB `<Config>` settings are neither exposed nor compared
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `packages/engine/lua/host.lua`, `apps/web/src/data/fromEngine.ts`, `apps/web/src/pages/TargetPage.tsx`
- **Observed Behavior:** `host.lua` never extracts `build.configTab` (boss preset, enemy level, shock/ailments, charges, flasks, conditional buffs). Two builds with wildly different config checkboxes (e.g., target has Pinnacle Boss off + 50% Shock + all charges; player has default config) are compared side-by-side on `TargetPage` and `PlanPage` with zero warning.
- **Impact:** Inflated/misleading build comparisons ("PoB warrior" trap) and blind AI reasoning.
- **Recommended Action:** Export active `build.configTab.input` / `placeholder` settings in `host.lua:details()`, surface config mismatches in `TargetPage` / `PlanPage`, and include active config in AI `brief.ts`.

#### `DATA-001` — Heuristic `diff.ts` strips numbers, overwrites duplicate skills, and omits jewels/flasks/charms/swaps
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/data/diff.ts:40-84`, `packages/engine/lua/host.lua:249`
- **Observed Behavior:** `modTemplate()` (`diff.ts:40-44`) replaces all digits with `#`, so `+15% Cold Res` matches `+45% Cold Res` (tier upgrades invisible). `skillChanges()` (`L47`) keys a `Map` by active skill name, silently dropping duplicate active skill groups and ignoring gem level/quality. `host.lua:249` skips `Swap`, `Jewel`, `Socket`, `Flask`, and `Charm` slots.
- **Impact:** Incomplete gear/skill diffs and blind spots for PoE 2 jewels, charms, flasks, and weapon-set swaps.
- **Recommended Action:** Retain numeric magnitudes for tier comparison, key skill groups by index/signature, and expose jewels/flasks/charms/weapon swaps in `host.lua:details()`.

#### `BUILD-001` — No cryptographic build revision ID, provenance metadata, or stale-advice invalidation
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/data/fromEngine.ts:67`, `apps/web/src/data/types.ts:40-59`, `apps/web/src/engine/protocol.ts:27-33`
- **Observed Behavior:** `id` is `engine-${role}-${code.length}-${code.slice(-12)}` (collision-prone, not a hash). `BuildView` and `AdviceResult` do not store `pobVersion`, `treeVersion`, target game version, config hash, or calculation timestamp. After a PoB2 update (`pob2.version` bump), cached `poetool.advice.v1` in `localStorage` is still displayed against the newly recalculated build without invalidation.
- **Impact:** Violates Section 2.5 Calculation Provenance; stale AI advice from an older PoB2 patch can display against a current build.
- **Recommended Action:** Compute a SHA-256 build revision ID from the canonical PoB XML/code + `pobVersion` + `treeVersion` + config hash; attach full calculation provenance to `BuildView` and `AdviceResult`; invalidate cached advice when revision or engine version changes.

#### `STATE-001` — In-flight AI request race condition & unserialized Web Worker calls
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/components/AskPanel.tsx:100-127`, `apps/web/src/engine/engine.worker.ts:80-86, 109-142`
- **Observed Behavior:** `AskPanel.ask()` does not verify `j.character?.id === result.characterId` before calling `j.setAdvice(result)` (`L125`). In `engine.worker.ts`, `onmessage` dispatches async handlers concurrently without a queue/mutex; `parity()` and `loadCorpus()` `await fetchText()` and reset `loadedCode = null`, which can interleave with concurrent `whatIf` calls on the single Lua VM.
- **Impact:** Race conditions corrupting active advice or Lua build state during concurrent operations.
- **Recommended Action:** Add a FIFO promise queue in `engine.worker.ts` so only one engine operation runs at a time, and guard `j.setAdvice` against stale `characterId` + request sequence ID.

#### `REL-001` — No timeouts, retries, or backoff on OpenRouter requests; fragile JSON extraction
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Location:** `apps/web/src/ai/openrouter.ts:321-360`
- **Observed Behavior:** `fetch` calls have no `AbortSignal.timeout`, no retry/backoff on transient 429/502/503, and JSON extraction (`content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1)`, `L360`) fails if a non-strict model includes braces in prose around JSON.
- **Impact:** Hung UI on stalled upstream providers; brittle parsing on free models.
- **Recommended Action:** Add a 45–60 s request timeout combined with user `AbortSignal`, exponential backoff (1–2 retries on 429/502/503), and fenced-block / balanced-brace JSON extraction.

---

## 2. Comprehensive Security Audit (Phase 2)

### 2.1 Security Architecture Strengths (Preserve These)
- **Strong CSP (`apps/web/public/_headers:5`):** `connect-src 'self' https://openrouter.ai` prevents exfiltration of the user's OpenRouter key to arbitrary origins even if an XSS bug were introduced; `script-src 'self' 'wasm-unsafe-eval'` blocks inline scripts; `frame-ancestors 'none'` blocks clickjacking.
- **Zero-XSS React rendering:** No `dangerouslySetInnerHTML` anywhere in `apps/web/src/`. All AI prose and PoB strings render as escaped text nodes.
- **Sound OAuth PKCE cryptography (`openrouter.ts:96-146`):** Uses `crypto.getRandomValues` (48-byte verifier, 16-byte `state`), `S256` challenge, one-time `sessionStorage` consumption, and strict `state` equality check.
- **SHA-256 verification of C build tarballs (`packages/engine/native/build.sh:7-30`).**

### 2.2 Security Findings

#### `SEC-001` — Unbounded zlib `inflate` enables Zip Bomb / 4 GB OOM DoS
- **Severity:** High | **Priority:** P0 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `packages/engine/native/lpobhost.c:11-39` (`ph_inflate`), `packages/engine/native/build.sh:51`
- **Description:** `ph_inflate()` decompresses untrusted base64url PoB codes in an unbounded `do ... while` loop into a `luaL_Buffer` with no maximum decompressed byte cap, while Emscripten allows up to `-sMAXIMUM_MEMORY=4GB`.
- **Evidence:** `lpobhost.c:24-34` checks only `Z_OK`/`Z_STREAM_END`, never cumulative output bytes.
- **Potential Impact:** A ~100 KB malicious PoB code shared in Discord/guides can expand to gigabytes, freezing or crashing the player's browser tab (and any future server-side/worker runner).
- **Recommended Remediation:** Enforce a hard decompressed output cap (e.g., 16 MB — real PoB XMLs are <500 KB) inside `ph_inflate()`, returning a Lua error when exceeded.

#### `SEC-002` — `poetool.eval(code)` shipped in production `host.lua` with full `luaL_openlibs`
- **Severity:** High *(Critical if ever exposed to untrusted input; currently mitigated by `engine.worker.ts` method allowlist)* | **Priority:** P0 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `packages/engine/lua/host.lua:555-565`, `packages/engine/native/pt_api.c:58`, `tools/pipeline/bundle-pob2.mjs:39`
- **Description:** `host.lua` defines `poetool.eval(code)` (marked `-- Development only`, used only by `tools/pipeline/extract-tree.mjs:46`), and `bundle-pob2.mjs` copies `host.lua` verbatim into `apps/web/public/engine/host.lua`. Meanwhile `pt_init()` loads all standard Lua libraries (`luaL_openlibs`, including `io`, `os`, `debug`).
- **Evidence:** `host.lua:555-559` calls `load(code)()` via `poetool_call()`.
- **Potential Impact:** Unnecessary arbitrary Lua execution primitive in production WASM bundle; if any future RPC handler forwards dynamic method names, it becomes immediate code execution inside the WASM sandbox.
- **Recommended Remediation:** Remove `poetool.eval` from `host.lua` and replace `extract-tree.mjs`'s `eval` call with a dedicated read-only `poetool.export_tree()` method (or load a dev-only script in Node tools only).

#### `SEC-003` — C/WASM memory safety bugs: unchecked `malloc()` NULL & `INT32_MIN` 2 GB stack OOB read
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `packages/engine/native/pt_api.c:21-28, 71, 85-91`, `packages/engine/native/lbit.c:43, 54-66`, `packages/engine/src/runtime.ts:93-95`
- **Description:**
  1. `pt_api.c:set_result()` (`L21-28`) and `runtime.ts:#withBytes()` (`L93-95`) never check `malloc` for `NULL`/`0` before `memcpy`/`HEAPU8.set`.
  2. `lbit.c:bit_tohex()` (`L61-64`): passing `n = INT32_MIN` (`-2147483648`) triggers signed overflow UB (`-n` stays `-2147483648`), bypasses `if (n > 8)`, and passes `(size_t)n` (~2 GB) to `lua_pushlstring(L, buf, (size_t)n)` on an 8-byte stack buffer.
  3. `pt_call()` (`L85`) casts signed `int payloadLen` to `size_t` without `< 0` check; `pt_dofile`/`pt_call` don't check `if (!L)`.
- **Potential Impact:** WASM memory corruption, information leak from WASM linear memory, or hard trap crashes.
- **Recommended Remediation:** Check `malloc` return values and integer overflow; fix `bit_tohex` using unsigned/clamped `n` before negation; validate `L != NULL` and `payloadLen >= 0`.

#### `SEC-004` — No Lua execution timeout / instruction-count hook
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `packages/engine/native/pt_api.c`, `packages/engine/lua/host.lua`
- **Description:** `lua_sethook` is never configured. Pathological PoB XML or crafted mod text triggering catastrophic Lua pattern backtracking or infinite loops hangs the Web Worker indefinitely.
- **Potential Impact:** Denial of service requiring tab reload (and permanent worker starvation in any future server/batch environment).
- **Recommended Remediation:** Add a Lua instruction-count hook (`LUA_MASKCOUNT`) with a generous per-call budget (e.g., 50M–200M instructions) that aborts via `luaL_error`, plus a worker-side watchdog timeout that terminates and respawns a hung worker.

#### `SEC-005` — Prompt injection via untrusted PoB XML strings & user input
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `apps/web/src/ai/brief.ts:40-48, 69-103`, `apps/web/src/ai/advice.ts:195`
- **Description:** Untrusted strings from imported builds (especially shared target builds)—including item names (`g.name`) and arbitrary custom mod lines (`g.mods`)—are interpolated directly into the `user` prompt without structural delimiters, length caps, or sanitization.
- **Potential Impact:** A malicious shared PoB code could hijack AI advice prose (e.g., social-engineering a player to buy overpriced items or visit phishing URLs). Currently bounded because AI cannot execute tools, mutate builds, or render HTML/links, and PoB measures every numerical step.
- **Recommended Remediation:** Wrap build data in explicit untrusted-data delimiters (e.g., `<build_data>` XML tags), instruct the system prompt to treat all content inside as inert data, strip/cap item names and custom mod lengths, and never allow AI prose to render clickable links.

#### `SEC-006` — "Remember on this device" defaults to `true`, persisting plaintext OpenRouter API keys in `localStorage`
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `apps/web/src/pages/AiPage.tsx:35` vs `apps/web/src/ai/openrouter.ts:2-3, 67`
- **Description:** `openrouter.ts:2-3` documents that keys live in memory by default, but `AiPage.tsx:35` initializes `useState(true)`, checking "Remember on this device" by default for both PKCE and manual keys.
- **Potential Impact:** Users on shared devices unknowingly persist plaintext OpenRouter API keys in `localStorage`.
- **Recommended Remediation:** Change `AiPage.tsx:35` to `useState(false)` (or clearly match documented policy and prefer `sessionStorage` for session persistence).

#### `SEC-007` — OAuth PKCE `?code=&state=` left in browser Back history
- **Severity:** Low | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `apps/web/src/pages/AiPage.tsx:53`
- **Description:** After exchanging the PKCE code, `AiPage` calls `navigate("ai")` (which sets `window.location.hash`), leaving `#/ai?code=...&state=...` in the browser session history stack.
- **Potential Impact:** Minor sensitive-parameter exposure in browser history (mitigated because PKCE codes are single-use and short-lived).
- **Recommended Remediation:** Use `history.replaceState(null, "", `${window.location.pathname}#/ai`)` instead of `navigate("ai")`.

#### `SEC-008` — Unvalidated bundle header offsets and path traversal in `bundle.ts`
- **Severity:** Low | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `packages/engine/src/bundle.ts:16-23`, `packages/engine/src/runtime.ts:55-61`
- **Description:** `parseBundle()` does not bounds-check `headerLength`, `f.offset`, or `f.size`, nor reject `..` segments in `f.path` before writing to Emscripten MEMFS.
- **Potential Impact:** Malformed/tampered bundle could write outside `/pob/` in MEMFS or throw opaque errors.
- **Recommended Remediation:** Validate bounds and reject absolute paths or `..` segments in `parseBundle()`.

#### `SEC-009` — Build & CI supply-chain pinning gaps
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `tools/pipeline/docker.mjs:7-8`, `tools/pipeline/fetch-pob2.mjs:8-35`, `.github/workflows/ci.yml:82`, `.github/workflows/deploy.yml:64`
- **Description:** `docker.mjs:7` uses mutable `:latest` (`pathofbuilding-tests:latest`) and non-digest-pinned `emsdk:4.0.10`; `fetch-pob2.mjs` clones by mutable git tag without pinning a commit SHA; CI/deploy runs `npx --yes wrangler@4` unpinned on every deploy with `CLOUDFLARE_API_TOKEN` in env.
- **Potential Impact:** Upstream tag/registry mutation could compromise CI builds or deployments.
- **Recommended Remediation:** Pin Docker images by `@sha256:` digest, pin `wrangler` as a lockfile `devDependency`, and record/verify the exact PoB2 commit SHA alongside `pob2.version`.

---

## 3. Performance, Scalability, Architecture & Testing Audit (Phase 3)

### 3.1 Performance & Scalability Findings

#### `PERF-001` — 432 MB+ Lua heap growth with no periodic GC in Web Worker
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Verified (`tests/golden/out/wasm/_timings.json:5`)
- **Affected Component:** `apps/web/src/engine/engine.worker.ts:68`, `packages/engine/native/build.sh:50-51`
- **Description:** PoB sets `collectgarbage("setpause", 400)`. `engine.worker.ts` calls `gc` only once at boot (`L68`). Across 27 loads in Node, Lua heap reached `442,993 KB` (~432.6 MB). Because WASM linear memory (`128 MB` → `4 GB`) never shrinks, repeated loads or future upgrade-engine runs permanently inflate tab RAM.
- **Impact:** High risk of tab OOM crashes on mobile browsers (especially iOS Safari) and 8 GB laptops.
- **Recommended Action:** Lower Lua GC pause (e.g., `collectgarbage("setpause", 120)` in `host.lua`) and run incremental/full `gc` after `loadCode`, `parity`, and `whatif` batches.

#### `PERF-002` — Redundant double `GetMiscCalculator()` per `whatif` & no cross-build caching
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `packages/engine/lua/host.lua:419-422, 451-522`, `apps/web/src/engine/engine.worker.ts:11, 39-44`
- **Description:** Every `whatif` call invokes `calculate()` twice (`before` and `after`), calling `GetMiscCalculator()` from scratch each time (~2× cost). Switching between character and target build invalidates `loadedCode`, forcing a full ~740 ms reload.
- **Impact:** Slows AI validation and will directly bottleneck the P2 deterministic upgrade engine (85+ candidates).
- **Recommended Action:** Read `before` from `build.calcsTab.mainOutput` (or reuse a single calculator per batch) and add a `whatif_batch(changes[])` API + client-side result cache keyed by `(buildRevision, changeHash)`.

#### `PERF-003` — Large initial download (~6.2 MB) missing immutable/versioned cache headers
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `apps/web/public/_headers:10-12`, `apps/web/public/engine/*`, `apps/web/public/catalog/*`
- **Description:** `pob2.bundle.bin` (4.75 MB), `pob-lua.wasm` (424.5 KB), and `tree-latest.json` (936.7 KB) are served from `/engine/*` and `/catalog/*`, which are **not** covered by `/assets/*` immutable caching (`_headers:11-12`).
- **Impact:** Repeat visitors re-validate or re-download ~6.2 MB unnecessarily.
- **Recommended Action:** Version filenames by `pobVersion`/content hash (e.g., `pob2-v0.23.1.bundle.bin`) and add `Cache-Control: public, max-age=31536000, immutable` for versioned engine/catalog assets.

#### `SCALE-001` — Single Web Worker serializes all PoB work
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `apps/web/src/engine/client.ts`, `apps/web/src/engine/engine.worker.ts`
- **Description:** All PoB calls share one worker and one Lua state. When the P2 deterministic upgrade engine evaluates 85+ candidates (1–2 s) or whole-tree heatmaps, interactive build loads or hover deltas will block behind it.
- **Impact:** UI sluggishness during future optimization/heatmap features.
- **Recommended Action:** First add a priority FIFO queue + `whatif_batch` in the single worker (fixing `STATE-001` & `PERF-002`); introduce a 2-worker pool only if P2 benchmarks miss budget (honoring Decision D1).

### 3.2 Architecture & Testing Findings

#### `ARCH-001` — Single-slot `localStorage` architecture limits multi-build & discovery vision
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `apps/web/src/state/journey.tsx`, `apps/web/src/ai/openrouter.ts`
- **Description:** Currently stores only 1 character, 1 target, and 1 advice object in `localStorage` (~5 MB cap). No build library, no historical snapshots, no leveling stages, and no backend/edge cache for community data or prices.
- **Impact:** Blocks progression tracking, multi-target comparison, and build discovery.
- **Recommended Action:** Migrate build/advice storage to IndexedDB (per Decision D5) with schema versioning and JSON export/import; keep user data browser-only while adding a stateless Cloudflare Worker (`api.ritzcar.dev`, Decision D7) only when permitted external data (poe.ninja economy, patch index) is added.

#### `ARCH-002` — Manual `host.lua` copy drift risk
- **Severity:** Low | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Affected Component:** `packages/engine/lua/host.lua` vs `apps/web/public/engine/host.lua`
- **Description:** Currently identical (verified via `Compare-Object`), but developers must remember to run `pnpm engine:bundle` after editing `host.lua` or `pnpm dev` silently runs stale Lua.
- **Recommended Action:** Add a Vite plugin or pre-dev/CI check that verifies byte equality or copies `host.lua` automatically.

#### `TEST-001` — Zero unit, integration, E2E, security, or AI tests; narrow parity coverage
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Verified (`package.json`, `tests/golden/`)
- **Affected Component:** Repository-wide (`package.json`, `tools/ref/*`, `apps/web/`, `packages/engine/`)
- **Description:**
  - `package.json` has **no `test` script** and no test runner (Vitest/Playwright).
  - The golden parity suite (`27/27` exact matches) is strong for core PoB math, **but** only exercises `load_xml` → `output()` on 27 synthetic builds that explicitly exclude uniques, jewels, flasks, charms, weapon swaps, custom `<Config>`, triggers, auras, curses, and channelling (`gen-corpus.lua:107`).
  - Completely untested: `load_code`/`export_code` (base64 + zlib), `whatif` (gem/passive/gear) + `whatifGem` state restoration, `advice_context`, `details`, `diff.ts`, `fromEngine.ts`, `stats.ts`, `bundle.ts`, UI flows, security edge cases (zip bomb, `INT32_MIN`), and AI JSON/recommendation quality.
- **Recommended Action:** Add Vitest for TypeScript unit/integration tests + WASM API tests (`load_code`, `export_code`, `whatif` isolation, zip bomb rejection, `lbit` bounds), expand the golden corpus with real/complex PoE 2 builds (uniques, minions, custom `<Config>`), and add Playwright smoke E2E tests for the core import → compare → plan → AI workflow.

### 3.3 End-to-End Calculation Integrity Workflow Assessment (Section 3.5)

| Workflow Step | Current Status | Notes / Blockers |
| :--- | :--- | :--- |
| 1. Import a known PoE2 build | **Works** (`load_code`) | Untested in CI (`TEST-001`); no zip-bomb cap (`SEC-001`) |
| 2. Validate imported build data | **Partial** | `load_code` errors on invalid base64/zlib/XML; no schema/version/config validation (`CALC-004`, `BUILD-001`) |
| 3. Execute PoB calculations | **Works** (27/27 parity) | Drops 4 summary stats + minion DPS (`CALC-003`) |
| 4. Capture baseline results | **Partial** | Captured in `BuildView`, but no revision hash or provenance metadata (`BUILD-001`) |
| 5. Generate AI analysis | **Partial** | Works in code; untested with real OpenRouter keys (`TEST-001`); incomplete context (`AI-001`) |
| 6. Propose structured modification | **Works** (limited) | Restricted to 1 support, 1 notable/keystone, or 1 rare item (`AI-003`) |
| 7. Validate modification | **Broken / Incomplete** | Silent skill/base fallbacks (`BUG-004`, `BUG-005`), missing support/gear legality checks (`BUG-007`, `BUG-008`) |
| 8. Execute modified PoB calculations | **Works (single step only)** | `whatifGem` mutates in-place (`BUG-006`); multi-step uses linear addition instead of PoB (`CALC-001`) |
| 9. Compare original vs modified | **Works (single step)** | Broken for multi-step cumulative comparisons (`CALC-001`) |
| 10. Verify configuration consistency | **Missing** | `<Config>` not exposed or compared (`CALC-004`) |
| 11. Present results to player | **Works** | AI prose more prominent than PoB `checkNote` (`UX-001`) |
| 12. Preserve original until explicit approval | **Works (read-only)** | Original is never mutated, but there is **no "Apply to sandbox & export PoB code"** flow yet (`CALC-001`) |
