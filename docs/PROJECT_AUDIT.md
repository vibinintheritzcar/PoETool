# Project audit

Pass 1 inspected the combined preview at `2fd3f63` on December 5, 2026.
See [baseline results](BASELINE_RESULTS.md) for reproducible failures and
[competitive analysis](COMPETITIVE_ANALYSIS.md) for benchmark coverage.

## Architecture and feature trace

- **Browser shell.** React and Vite implement a hash-routed journey. Entry points are
  the import form, clipboard shortcut, example, and saved profiles. Character, target,
  gear, skills, tree, plan and feedback share `JourneyProvider`. The character and target
  comparison maps results via `fromEngine.ts` and `diff.ts`.
- **Calculation.** A dedicated worker loads the pinned Lua files and native runtime
  shims into Emscripten. Lua calls produce headline stats, gear, skills, passives and
  single-change measurements. CI compares the calculation output to native LuaJIT of
  the same PoB2 release. The application lacks desktop's full configuration and
  breakdown UI. The tree draws one latest catalog and the gear and gem pages are
  read-only. The lab exposes parity and corpus smoke checks.
- **State and storage.** The live pair and checklist use localStorage. IndexedDB saves
  named character and target codes. Switching profiles reloads the pair into the worker
  and commits both views after success. Profiles cover the common return-to-build workflow.
  Profile search, export, schema migration and per-profile plan history are absent.
- **Services.** There is no backend database, POETool account, API server, cron job or
  server-side cache. Cloudflare serves static assets. Vite splits and hashes assets.
  OpenRouter OAuth uses PKCE, and OpenRouter and OpenCode Go take tab-memory keys. Model
  requests go from browser to the selected provider and can include the player's build
  summary. Feedback links to GitHub Issue Forms. poe.ninja is an outbound handoff.
- **Integration safety.** The deploy CSP restricts connections to the site and configured
  providers. The Go request shape, key isolation and legacy key removal passed mocked
  browser tests on the preview. The live browser origin and OpenCode Go acceptance
  remain unverified. Contributor models show a training disclosure. Build-provided
  names and modifiers enter the AI prompt and need bounded handling. Model output is
  rendered as text and a limited change vocabulary is interpreted by the engine.
- **Maintenance.** The workspace has an engine package and one application. The raw
  Lua host and Pixi tree own most domain logic. `JourneyProvider` combines persistence,
  worker lifetime, plan and selector logic. Long AI settings/provider modules deserve
  separation when a concrete change requires it. Keep that refactor behind workflow tests.
- **UX and performance.** Import, profile switching, comparing a pinned target and
  the sample plan are useful. The sample is marked. The real plan is primarily differences
  and optional AI. Several buttons describe forthcoming trade and discovery support.
  The first engine import has the biggest visible delay. Current route dependencies
  load Pixi code through the eager shell. Profile, AI and tree failure handling are uneven.
  Initial mobile coverage is one Chromium viewport. Keyboard navigation, screen reader
  descriptions and contrast need a separate systematic pass.
- **Delivery.** GitHub Actions builds a pinned compiler image, runs the parity corpus,
  generates a tree catalog and engine bundle, checks TypeScript, builds and uploads
  previews. Deployment runs on main. Generated assets and vendor are ignored.
  The GitHub repo reported no open issues and three open PRs at baseline. Version updates
  are manual, the release checklist still contains checks owned by the site operator.

## Tracked findings

| ID and priority | Evidence and impact | Change, dependencies and complexity | Acceptance |
|---|---|---|---|
| A01 · P0 · Invented combined stats | `journey.tsx` and `PlanPage.tsx` sum independent `whatif` deltas. Two replacements for the same ring raised one displayed life total to 2,054. | Keep real current stats from the imported build. Preview individual measured effects against that same baseline. Treat completion as checklist progress. `journey.tsx`, `PlanPage.tsx`, `StepPlate.tsx`, `TreePage.tsx`. Medium. | Checking off incompatible alternatives leaves imported character stats unchanged. Each preview uses its own measured result. Example retains its explicitly synthetic progression. |
| A02 · P0 · Saved-build loss | The restore catch sets the code to null after a single blocked bundle request. Startup also reuses import logic that resets checklist progress. | Separate restore from user replacement. Keep original codes, report failed roles, allow retry, preserve newer selections and progress. `journey.tsx`, `App.tsx`, worker and empty states. Medium. | Offline or failed boot preserves stored codes and done state, and a retry opens the same build without a reload. |
| A03 · P0 · False green release gate | `tools/ref/compare.mjs` takes its expected set from native outputs. With empty outputs it prints 0/0 and exits zero. | Use committed XML files for expected names and fail on incomplete or unexpected outputs. Low. | Empty corpus, missing output, and zero overlap fail. Current fixtures still pass. |
| A04 · P1 · Unsupported game builds | A valid compressed PoB XML fixture with a future tree reaches an opaque nil engine error. | Validate version using pinned PoB's recognized trees before load. Display a specific message and preserve active build. `host.lua`, `journey.tsx`. Low. | Old supported and pinned builds open. Unknown versions fail cleanly and a valid retry succeeds. |
| A05 · P1 · Real plan needs AI | Without a key, a real character sees differences and setup. The existing `whatif` is sufficient to measure a bounded list of passives. | Offer an explicit local passive ranking with an objective and point costs. Reuse the worker and pinned tree. Medium. | Representative fixture yields measured legal choices or explained empty state. No network API call. |
| A06 · P1 · Unverified provider access | Mocked Go works, but third-party egress is denied here. Provider scope and CORS vary. | Owner's real-key preview smoke, document reachability, and keep existing free route. External dependency. | Valid requests from preview complete with intended allowance and no persistent keys. |
| A07 · P1 · Weak patch compatibility signal | Upstream release matches pin today. No release notification job. Tree catalog and comparison haven't been verified across versions. | Read-only scheduled release watch, explicit manual bump and corpus review. Version-aware catalog check. Medium. | New supported release gets surfaced without deployment changes and mixed tree IDs never produce false diffs. |
| A08 · P2 · Ranking and display coverage | Hard-coded 75% resistance assumptions, incomplete skill and item comparison, no breakdown or configurable target scenario. | Report PoB-derived caps/config context and expand measured comparisons incrementally. Lua output fields and fixture coverage. Medium. | Fixture with higher/lower custom cap and different configurations shows correct caps and explanatory context. |
| A09 · P2 · Startup and accessibility | 6.11 s local cold import and 634 kB entry chunk, 430 MiB Node heap at suite end. Mobile smoke is narrow. | Lazy-load expensive routes, measure entry and engine independently, audit keyboard focus and progress/error announcements. Medium. | Initial payload drops without import slowdown. Main workflows can complete by keyboard at mobile and desktop widths. |
| A10 · P3 · Manual discovery handoff | Browse and market analytics remain on external sites. Guide proved simpler than account integration for the current product. | Preserve manual handoff. Consider supported economy API and source-attributed snapshots after data permission and freshness checks. Medium. | No undocumented APIs. Data show league and as-of date, with graceful outage behavior. |

No new security vulnerability was demonstrated in the credentials path. Production
dependency scanning and browser CSP address different layers. Audit findings concern
reliability, accuracy and supported integration behavior unless marked otherwise.
