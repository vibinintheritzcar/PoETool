# Follow-up audit after Claude's changes

Audited `main` at `cd5f1c6` on December 5, 2026. The [first audit report](report.md)
remains the historical baseline. This review covers the current application and recommends
changes for the next implementation pass.

## Current state

Claude merged the earlier correctness and recovery work and added PoB-generated passive,
item and gem details, a passive tree atlas, touch zoom and recentering, and warnings for
partially understood builds. OpenRouter is the sole AI provider. The tab's key survives a
reload in sessionStorage under D20. Stable-release detection is on main. GitHub reported
a successful deployment run for the audited commit and zero open issues. Direct requests
to the live site and competitor websites were denied by this Cloud environment.

The clearest product direction remains a guided PoE 2 workflow. Use poe.ninja to find a
reference, POETool to compare and choose a measured next action, and Path of Building to
edit and verify in depth. Three choices for a point budget already work without an AI key.
The highest-value expansion is a measured target gear swap with explicit comparison
assumptions.

## UI, UX, and feature review

| Area | Current behavior and evidence | Priority and recommendation |
|---|---|---|
| Comparison accuracy | A pure adapter check compared identical ring bases with +10% and +35% fire resistance. `diffBuilds` returned zero gear changes, and the UI summary read “Your gear lines up with the target's.” The mod template masks the roll. Skill comparison also omits level and quality. | **P1.** Show matched affixes with changed rolls, plus missing mods and changed base or unique. Preserve units, sign and ranges. Add skill rank, level and quality before claiming a match. Verify against equivalent PoB swap results and fixtures. |
| Patch warnings | A golden build with one unknown passive shows the character warning. The plan still offers measurement with only the compact header flag. In a separate engine check, replacing a disabled support with an unknown disabled support kept the headline stats identical, yet D22 reported it as missing. | **P1.** Label computed results from incomplete builds next to the decision. Account for enabled gem and group state, or separate inactive unknown entries from omissions that affect numbers. Test active, disabled and alternate-set cases. |
| Passive tree | Chromium loaded the atlas and zoom controls at 320, 390 and 1,280 px. “cold resistance” returned 35 matches in the golden build view. Search highlights the canvas and gives a count. Zoom buttons are reachable, and no matched node is available as a keyboard-selectable result in the DOM. | **P1 accessibility.** Add a short, live-announced result list with node name, one stat line and an action that centers the node and opens its detail. Verify that search, selection and detail dismissal work with keyboard, touch and reduced motion. |
| Tooltip usability | At each tested width the first gear card opened PoB detail through touch or focus, and Escape dismissed it. One desktop tooltip occupied 541 px of a 720 px viewport. Passive and gear overlays have no scroll affordance for longer output and use pointer-events disabled. | **P2.** Keep compact hover previews. Add a selectable detail panel for long text, with scroll, dismissal and focus return. Test long rare items, gem scaling text and passives on small screens. |
| Import and target editing | Existing browser coverage exercises pasted codes, version errors, recovery and profile switching. Replacing a target calls `clear("target")` from the current comparison before a replacement code is validated. | **P2.** Keep the old target until the new one loads successfully. Give the existing comparison a cancelable replacement form. Test malformed replacements and profile saves during changes. |
| Growth guidance | The core path includes PoB-measured passive damage or toughness rankings and isolated AI what-ifs. Current plan inputs expose little of the skill group, enemy context, conditions or equipment set behind DPS and EHP. | **P1/P2.** Show a compact comparison context on both builds, then implement one measured target-slot swap. Explain whether each candidate is gain per point or an absolute change. Add reversible sandbox combinations only after a single-swap round trip is reliable. |
| Profiles | Local named pairs can be saved, opened and updated. The model holds character and target codes with no export, tags or last-updated metadata. | **P2.** Add validated, versioned JSON backup/restore and show a class, skill and last-updated label in each row. Keep the plan and AI keys out of backups unless a later format explicitly supports non-secret plan data. |
| Discovery, economy and trade | The target picker links to poe.ninja. Step cards can link to official trade. The app has no price or population-data workflow. | **P3.** Improve the copy/paste handoff and explicit league context first. Consider documented economy lookups with snapshot date, lag indicators and failure states. Keep ladder analytics on poe.ninja unless a permitted source and clear user need emerge. |
| Deployment, performance and QA | Main CI passes. The entry bundle is 351.81 kB raw and 110.06 kB gzip. Deferred tree code is 291.14 kB raw, and the atlas is about 1.2 MB. Default Cloud Python 3.12 failed `catalog:art` before Python 3.14 was activated. The local browser smoke also had stale error wording from the pre-Claude revision. | **P2.** Refresh Cloud setup to provision the documented Python/Pillow pin and build art automatically. Add pinned browser checks to CI. Profile cold import and canvas memory on a real low-memory phone before raising cache limits. |

## Competitive comparison

| Player job | POETool on the audited revision | Path of Building Community Fork, PoE 2 edition | poe.ninja |
|---|---|---|---|
| Open and keep a character | Browser paste, an example, a guided no-install route and named profiles | Deep editable local saves and share codes, with import supported by desktop | Account and ladder character views with documented account connection and export handoffs |
| Understand stats | PoB2 WASM, plain-language diagnostics, individual what-ifs and PoB tooltips | Detailed calculation breakdowns, configurable enemies, skill setups and testing conditions | Character snapshots and population comparisons |
| Plan changes | Three ranked passive options when the fixture supports them. Real combinations require an exact future sandbox. | Deep tree, gem and item editing with recalculation and item comparison | Reference builds and trends for discovery |
| Inspect a tree | PoB atlas with touch zoom, highlighting and native tooltip text. Search results are visual. | Editable tree, path tracing, spec variants and node calculations | Online character trees and passive popularity in prior sourced review |
| Compare equipment and gems | Practical read-only pages. Roll, quality and config differences are the leading gaps. | Item and skill planners with adjustable rolls, links, support gems and calculations | Equipment, skill and gem usage as discovery inputs |
| Find a build or price an upgrade | Outbound discovery and trade links | Trade-assisted item search and planning | Ladder, skill, class and league filters plus economy and history. Current live coverage and update intervals were unverified. |

PoB capability evidence comes from the [pinned upstream project](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/v0.23.1)
and its checked-out source. The official latest stable release still resolved to v0.23.1.
For poe.ninja use the previously captured [account and character announcement](https://poe.ninja/posts/dawn-of-the-hunt),
[API reference](https://poe.ninja/docs/api), and [earlier comparison](competitors.md).
The sites could not be re-audited interactively. Benchmarks describe applicable workflows
and do not establish current competitor performance.

## Recommended order

1. Fix comparison claims and partial-build decision labels before extending ranked recommendations.
2. Add real-character launch checks, live OpenRouter OAuth verification, and signed-in poe.ninja copy verification.
3. Expose accessible passive search results and test long tooltips on phone and desktop.
4. Show comparison context and measure a target item swap against one explicit PoB baseline.
5. Make profiles portable, automate Chromium tests, and stabilize Cloud tree-art setup.

The existing browser-only, local-code flow remains a good fit. Preserve D20 and the approved
data sources. Treat a ladder clone, general-purpose editor, and economy backend as separate
later decisions with evidence requirements.

## Validation and handoff

- Five Node tests, type checking, native/WASM parity (27/27), `ref:imports`, tree catalog,
  atlas generation and production build passed. Native tooltip tests verified the loaded
  build stayed unchanged.
- The browser smoke initially stopped on the previous unsupported-tree message. After
  aligning that assertion with the new wording, the production-build run verified code
  rejection, retry after engine fetch failure, exact stats after checklist changes, both
  passive ranking goals, tree navigation and reopening a saved character/target pair.
  Cold imports were 5.01–6.66 s across three local runs. Damage and toughness rankings
  took 1.85 s and 0.80 s on the golden fixture.
- The responsive pass was Chromium only. Actual multi-touch gestures, iOS Safari,
  assistive technology, very long tooltip text, signed-in services and real 1.0 builds
  remain to verify.
- This follow-up changes the audit docs and one smoke-test assertion. Product behavior
  changes are proposed in the priority table for Claude's next pass.
