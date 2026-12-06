# POETool product audit · December 6, 2026

Audited `main` at `4b4c87f`, the revision in the latest successful deployment run when
the audit started. This is an audit and a proposed sequence of work. The December plan,
D32 and the D33 feature freeze remain the decision record. The previous audit predates the
ranker, character check-up, combined measurements, guide stages and the release refocus.

## Verdict

POETool has a reason to exist. A player can paste their own character, get real Path of
Building calculations and see measured upgrade options without an account or AI key. Its
largest gap is the distance between seeing a ranked number and completing the first upgrade.
The current plan answers “which measured change moves this number?” more reliably than
“what can I do right now, given my level, points, items and play situation?”

The strongest workflow is **find or refresh a character in poe.ninja → diagnose and pick a
change in POETool → make it in-game or test it in PoB → refresh the same character again**.
The target is optional, and the next useful action should be obvious even without one.
The plan is the product. Gear, skills, tree, AI and export should make that plan easier to
understand, act on or verify. The owner identified excessive labels and clutter and asked
for a sleeker default with a first-run walkthrough replayable from Settings. That direction
shapes the design below.

## Vision drift

| Decision or principle | Current evidence | Recommendation |
| --- | --- | --- |
| D13 and D33, one understood next action in under a minute | Ranking works with no target or key. The character page still calls choosing a target the primary next action and labels opening the plan “Skip to my plan”. Eight ranked options and multiple controls can precede a clearly actionable instruction. The technical timing gate has synthetic evidence. The human comprehension gate is open. | Lead with **See my next upgrade** after an import. Keep the character check-up visible. Offer **Compare with a guide** as the secondary path. On the plan, give the first feasible action the strongest visual emphasis and disclose alternatives beneath it. |
| Borrow accuracy and explain the number | Native engine parity and PoB-backed single and combined calculations retain the original strengths. Side-by-side numbers use each code's own skill, loadout and calculation settings. The public comparison shows a target skill name but no shared baseline or clear settings comparison. “Where the gap comes from” implies attribution from a raw difference list. | Distinguish imported snapshots from controlled measurements. Label the active skill, loadout, enemy preset and known enabled conditions where PoB exposes them. Mark unknown context and make clear which original build is held fixed for a measured swap. Keep settings editing in PoB under D32. |
| Deterministic first, AI second | The no-key plan ranks first, and AI explanations follow it. The zero-result state tells players to try another goal or ask AI, which requires accounts and gives little help fixing the underlying problem. | Explain whether the limitation is missing input, an unsupported measurement, or a true low-gain outcome. Give a deterministic recovery action first. Keep model choice and advanced suggestions away from the main task. |
| Answer first, depth on demand | D33 collapsed combined simulation and removed the lab from the rail. The plan still opens a parallel comparison, progress count, goals, warnings and accordions. PoB terms such as Spirit, support replacement and passive path can remain unclear to a player. | Keep the existing visual language. Tighten the hierarchy around finding, act, expected result and verify. Supply short in-context explanations, with full stat and PoB details one action away. |
| Local, reusable and safe | Profiles save named character/target codes in IndexedDB. The active journey keeps one global progress set, character imports and profile opens reset it, and target replacement clears the saved target immediately. AI keys are tab-scoped under D20; settings and saved advice use local storage. | Preserve the current build during failed replacements. Give progress and refresh a clear scope. Consider portable profiles only after observing actual continuity problems. |
| Patch day should not strand players | A newer stable PoB2 release is monitored and can trigger a proposed version bump. Unknown newer trees have a tailored failure; partial content gets a warning. 1.0 character data and the live handoffs still need human checks. | Treat PoB release, parity rebuild, public deploy, and real-character checks as different milestones. During the compatibility gap say which import is blocked, keep the prior build usable and give a verified alternative. |
| Original editor/library ideas vs later decisions | The original milestone plan included editors, indexed browsing and extensive market features. D8, D11 and D32 deliberately deferred or removed them. D33 pauses feature expansion pending five player sessions. | Audit the agreed new-player job. Revisit optional additions against observed problems and permitted data sources, through a new decision where needed. |

## Jobs compared

| Player job | Path of Building Community Fork, PoE 2 edition | poe.ninja | POETool opportunity |
| --- | --- | --- | --- |
| Discover builds and get a character snapshot | Local import and saved builds. Imported builds can be fully inspected. | Account and character views, public builds, league and popularity discovery; previously documented copy-code handoff. | Give exact source-to-destination copy instructions, meaningful names and a clear refresh path. Preserve the active comparison while replacing one side. |
| Find the first change on my character | Detailed calculations, config, tree and item analysis give an expert powerful manual what-ifs. | Gear and skill usage show what other players use; population patterns are useful for finding a reference. | Rank a bounded set of changes on this character, explain trade-offs and feasibility, and give a single instruction the player can follow. |
| Compare and test a real upgrade | Deep settings, item editor, gems, tree snapshots and saved variants. | Equipment and passive reference views. | Use an apples-to-apples PoB measurement and explain the gap between baseline comparison and a candidate. Let a player copy a measured variant back to PoB. |
| Buy or use the upgrade | Tools for experimenting with items and trade-related planning in the editor. | Economy snapshots and pricing context, subject to dataset and league support. | Send the player to official trade with a transparent search scope and copyable requirements. Validate league selection before adding pricing. Offer the documented in-game file for supported content. |
| Return after playing | Local build files are easy for experienced PoB users to version or keep. | Character refresh provides a new observed snapshot. | Help the player refresh an existing character or named profile, then show what changed and whether the old problem is resolved. |

PoB claims use the [pinned PoE 2 README and source](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/v0.23.1).
poe.ninja claims use the previously captured [Dawn of the Hunt post](https://poe.ninja/posts/dawn-of-the-hunt),
[API reference](https://poe.ninja/docs/api) and [previous comparison](audit/competitors.md).
Cloud egress rejected direct requests to the public POETool site, poe.ninja and OpenRouter.
Current poe.ninja navigation labels, prices, signed-in copy and provider behavior were not
reverified. The comparison describes jobs and capabilities rather than live competitor timings.

## Findings by surface

“Reproduced” means observed in the local production build. “Code review” identifies a
reachable behavior or an uncovered case, and the proposed fix should have a regression
test. Product hypotheses need the guild sessions below.

| ID / priority | Surface and finding | Recommended fix or acceptance check |
| --- | --- | --- |
| A01 / P1 | **Start and character. Reproduced.** The app's main promise is to recommend an upgrade, but the primary no-target CTA leads to Target. At first use “Skip to my plan” sounds like bypassing a required step. The no-install instructions are collapsed behind the code field. | Make the plan the primary continuation. Keep the code form and add a direct, visible **Get my character code** path. Ask a first-time player to get a code without prompting and record where they pause. |
| A02 / P0 | **Target replacement. Reproduced.** With two imported builds, press **Change target**, submit an invalid code, and the comparison disappears. The previous target is already cleared from the active browser journey. | Keep the active target and its ranking until a replacement validates. Give the form a Cancel action. Keep explicit removal separate. Test invalid and newer-version replacements, reload during replacement, and one in-flight stage change. |
| A03 / P1 | **Stat trust. Reproduced.** Changing only the enemy fire resistance setting in a copy of the Titan fixture raised displayed damage from 349 to 633. The page reported matching equipment, skills and passives and showed no calculation settings. Target copy says differences explain where the gap comes from even for different skills and configurations. Steps measured on a partial import can still carry confident gain language. | Add read-only calculation context and show partial or differing context by the affected comparison. Use a same-code fixture with a changed enemy setting and a second fixture with different skills. Verify a target-item swap still measures against the original character settings. |
| A04 / P1 | **Plan readability. Reproduced.** The synthetic Titan reports two unmet requirements and separately auto-opens a large cold resistance step marked 1. Both can read as “do this first”. On the example at 390 × 844 px the first ranked card starts at y=846 and its actions start at y=1342. At 320 × 844 px the actions start at y=1631. Without a target, each stat bar has its own scale and no visible reference for its relative length. | Put the highest-priority verified problem into one **Start here** block with an action. Keep no-target absolute stats compact, put details/compare below or behind disclosure, and use shorter step summaries. Show the tested item or passive cost and one direct action without reading a paragraph. Preserve the full diagnostic and ranked alternatives. |
| A05 / P1 | **Feasibility and alternatives. Code review.** Gear checks PoB slot validity, while ordering uses measured damage/toughness, point cost and resistance gains. The list does not establish affordability, gem availability, attribute feasibility or passive points available. Rare-item similarity is promised without measuring a second item. Support candidates can compete for one socket, and gear and resistance recommendations can touch the same slot. | Label hypotheses, requirements, point paths and same-slot/support alternatives. Show measured upsides and losses rather than translating a high score into a blanket “best”. For resistance fixes describe the modelled modifier and uncertainty about obtaining it. Keep compatible choice and sequential progress distinct. |
| A06 / P1 | **Accessibility. Reproduced.** “Rank for” exposes a radio group backed by buttons. Arrow Right leaves **Both** selected at desktop and phone widths. Visual search results are keyboard-selectable in the current tree code. | Use native radio inputs or implement complete radio-group keyboard behavior. Include visible focus, live ranking state, mobile reading order, 200% zoom, reduced motion, VoiceOver and NVDA in the focused acceptance pass. Test actions with screen reader and keyboard, not only visual overflow. |
| A07 / P1 | **Re-import, profiles and progress. Reproduced and code review.** A checked step survived reload but disappeared when the exact same character code was pasted again. Named profiles store two codes, while goal and checklist progress belong to the active journey. Opening a profile also clears checked steps. Target changes can retain slot-based completion ids. Duplicate or stale profile identity is hard to recognize from names alone. | Fix progress scope and make refresh intentional. Test switching two profiles, restoring the same profile and replacing a target with a different item in the same slot. If guildmates repeatedly lose orientation, add class/skill metadata, update date, and optional local export/import without credentials. |
| A08 / P2 | **Gear, skills and tree. Code review.** The inspector and keyboard passive search are useful. **Show in skills** opens the general skills page. The tree renders the first planned path preferentially, even when a different step is reached through a focus link; the guide-export hint can lead to a character/plan tree instead of the selected guide's tree. Long PoB tooltips still lack real phone verification. | Link steps to the exact skill/group or passive path. Make it explicit whether the tree is showing current, guide or a particular preview path. Keep long tooltips scrollable and dismissible, and use readable modifier text when the canvas is unavailable. |
| A09 / P1 | **Completing a step. Code review.** **Find on trade** opens an intermediate panel with a base search and handwritten league. The base may match items without the desired mod, and Standard can be wrong for the player. **Mark as done** updates progress independently of a fresh character, so the ranking still uses the old gear. | Use a shared visible league setting and label search scope. Keep exact mods copyable where players need them. On completion give a one-click “Refresh my character” path with the previously saved build still in view. Show whether the change has been confirmed by recalculating a new snapshot. |
| A10 / P2 | **Combined preview and export. Reproduced and code review.** The collapsed combined panel follows D33. Its all-selected default dropped Concentrated Area because the other chosen steps filled the skill’s five support slots. Its copy handler has no visible rejection path. The target `.build` download works in Chromium and explicitly omits passives. | Start with compatible selections or let the player choose two, show conflicts before applying, and retain the skipped-change summary. Handle clipboard denial with selectable PoB code. Validate the downloaded file in the game and document exactly what it contains. |
| A11 / P1 | **Reliability and feedback. Code review.** The CI desktop sweep checks many builds, but opening a route and checking DOM text is a different test from successful replacement, switching profiles, accessibility and completing the trade/refresh loop. The historical Python audit smoke still references retired UI. Release docs, README and product docs disagree about whether combined testing exists, which control opens the plan and how phone support is scoped. | Make the release checklist and current project plan the canonical references. Update or retire superseded smoke assertions. Add a short job-based scenario to CI for failed replacement, no-key ranking, one verified action, reload and repeat. Keep feedback copyable with version and situation, with no build data added by default. |
| A12 / P1 | **AI and privacy. Code review.** Tab-scoped keys, browser-side requests, an explicit AI action and restricted CSP match the local-first choice. The manual GitHub Actions check exercises a capped owner-supplied key and model output. It does not exercise webpage OAuth/PKCE, tab lifetime, provider CORS or consent UI. | Keep AI optional. On the owner's browser, test connect, reload, forget, a free-model failure and recovery. Verify outgoing prompt and contributor disclosure with synthetic builds, and credentials absent from local build/profile/feedback state. D20 governs provider support. |
| A13 / P0 release gate | **Patch, external handoffs and real devices. Deployment metadata verified; player paths open.** The release job passed at the audited SHA and PoB2 latest matched the pin. Real launch codes, poe.ninja signed-in copy, official trade prefill, a physical phone and the in-game planner import were outside this environment. | Complete the human release checklist. Exercise compatibility gap and successful restart from a retained profile. Confirm the official league name and a representative updated PoB code when 1.0 data releases. |

## Sleeker default and first-run walkthrough

Treat this as a single UX change. The default screens get shorter because onboarding
moves to a walkthrough and to contextual help when the player needs it. Keep actionable
labels, accessible names, validation, omitted-content notices and explanations of what
AI sends. Collapse repeated guidance and setup controls.

| Surface | Default view | On demand |
| --- | --- | --- |
| Start | Paste your character, **Get my code**, and **Try an example**. One line explains the job. | Copy instructions for the chosen source, compatibility details, and what the example shows. |
| Character | Build identity, the highest-priority issue, and **See my next upgrade**. | Full stat explanations, other findings, refresh and profile management. |
| Plan | The first action, the expected change and the means to act. Keep **See other options** close. | Goal switching, full ranking, comparison bars, engine context, AI and combined measurements. Keep a visible brief warning when a result is incomplete. |
| Target and inspectors | One clear context label and the essential comparison or item information. | Changed modifiers, PoB tooltips, guide stages, and export. Use contextual copy on the action that needs it. |
| Navigation | Keep the character and plan easy to reach. Group secondary tools so the small-screen header uses less space. | Let **Settings → Replay walkthrough** reopen the guide. A short Help entry can point to import and refresh instructions. |

**Walkthrough flow.** On the first visit, offer **Quick walkthrough** and **Skip**. Keep
pasting available immediately. Use three short steps on the real screens: get or open a
character (offer the bundled example), pick a goal and inspect the first recommendation,
then act in-game or open PoB and return with a refreshed code. Explain that a guide
target is optional as the player reaches comparison. Each step should use one instruction
and one clear action, with Back and Exit available. Avoid teaching AI, combined previews
and all navigation up front.

**State and replay.** Store a small local preference for dismissed or completed
onboarding, versioned separately from builds. Replay uses the current build read-only,
or a temporary example. It must preserve the current character, target, profiles,
steps and AI settings. Keep progress, dismissal and focus accessible, and let players
continue when example download or the engine fails.

**Acceptance.** On 390 × 844 px, the core plan action should be reachable in the initial
view in a typical case. With an urgent issue, its action should take that place. Test
first visit, skip, completion, reload and replay on the same saved profile. Test the
whole walkthrough using Tab, Enter and Escape and verify large text and touch
interaction. Observe at least one player who skips it and one who uses it. Compare
whether either can get to an understood next action and repeat the workflow unaided.

## Game plan

| Order | Scope | Exit check |
| --- | --- | --- |
| 1 · Freeze-compatible fixes | A02 first, then A01/A04/A06. Keep valid target state on failed replace, route the player directly to the plan, resolve competing “first” signals and fix keyboard goal control. Prototype the quieter default and short walkthrough described above. Update the public instructions alongside the changes. | Invalid/newer target leaves the old comparison intact through reload. A fresh player can find the plan without selecting a target. The first action can be read and reached on a phone and entirely by keyboard. The walkthrough can be skipped and replayed from Settings without changing saved builds. |
| 2 · Prove the release loop | A13 and A12. Use five guildmates across first-time, returning and experienced PoB users. Include a phone, a first import, a refresh and a guide from another source. Run the signed-in and in-game checks with the owner. Keep a simple manual tally, consistent with the no-telemetry promise. | Five sessions recorded. Each player tries “why am I dying?” or another real upgrade goal. Measure paste-to-first-understood-action under 60 seconds and whether they can name and complete that action. Ask D33's three questions: what did they paste, what did they do next, and what did they open instead? Record blockers individually. |
| 3 · Repair trust and the repeat visit | Address A03/A05/A07/A09 from observed friction. First make calculation assumptions and feasibility honest, then tighten trade-to-refresh, profile scope and verification. Extend the UI tests from the actual failure cases. | A player distinguishes an imported comparison from a measured change, can explain what to obtain or allocate, and can reopen the same character and see whether it worked. PoB parity and the unknown-stat behavior remain green. |
| 4 · Expand only when the evidence supports it | If repeat visits stall, prioritize portable profiles and a previous-versus-current comparison. If the range of feasible suggestions is insufficient, add measured gem levels/quality or bounded low-cost candidate categories. If shopping is the main blocker, evaluate documented economy data with league, freshness and fallback. Improve item/skill deep links and guide handoff when navigation repeatedly blocks action. | Each approved addition has a named player problem, a before/after task and a measurable improvement. Keep the PoB editing boundary, local-first delivery and source permissions from D8/D20/D32. |

Recommended release gate for POETool's core promise: correctness of saved state and measured
output, one understood first action, successful outbound handoff where relevant, and one
successful refresh. Track time and failures by task rather than feature count. The first
implementation PR should cover **A02, transactional target replacement**, with the direct
no-target plan entry and the slimmer default close behind. This audit does not change product behavior.

## Validation and handoff

- Local production build at `4b4c87f` with regenerated PoB bundle and pinned v0.23.1.
  All 20 Node tests, TypeScript checks, build and `ref:imports` passed.
- GitHub's [deployment for the exact SHA](https://github.com/vibinintheritzcar/PoETool/actions/runs/47590624882)
  passed native/WASM parity and deployment. The [refocus PR workflow](https://github.com/vibinintheritzcar/PoETool/actions/runs/47582895422)
  passed the 27-fixture browser sweep. That PR run is separate from this local exploratory audit.
- Local Chromium at 390 and 1280 px opened a synthetic Titan with no target and key,
  produced seven cards in about 9–10 seconds from submit, and visited Character, Plan,
  Target, Profiles, Gear, Skills, Tree and AI without page errors or document-level horizontal
  overflow in the checked states. Adding a valid Warbringer target produced eight steps on
  desktop and downloaded the target `.build`. Invalid replacement and radio arrow behavior
  reproduced as above. These are timings on synthetic builds in one Cloud computer.
- The bundled example was also checked at 320 and 390 px for first-action placement and
  the default combined selection. Passive search smoke passed at 320, 390 and 1280 px.
- A config-only target change and zeroed progress after exact-code re-import reproduced
  separately in Chromium.
- Live external pages, assistive technology and physical devices were outside this run.
  No external account, API key or real player's save was used.
