# Improvement roadmap

> Superseded by [the December improvement plan](../plan-2026-12.md); milestones 1–3 here are done.

The [follow-up audit](followup.md#recommended-order) reprioritizes the remaining work
after the tree art, native tooltips, touch controls and newer-content warnings shipped.

The execution order Codex recommended after the December 2026 audit. It's a proposal: the plan of
record stays in [MILESTONES.md](../../MILESTONES.md) until the owner adopts changes there.
See [audit findings](findings.md#tracked-findings) and
[architecture decisions](../decisions.md#d18--decisions-from-the-december-audit) for evidence and trade-offs.

| Milestone | Priority and dependencies | Tasks | Expected result and acceptance | Verification |
|---|---|---|---|---|
| 1. Trust and recovery | P0. Existing engine and profiles. | A01 real plan semantics, A02 retain and reopen saved codes, A03 fail-closed fixture comparer. | Imported stats stay exact after checklist changes. Interrupted reload is recoverable. Empty or partial output fails CI. | Existing corpus and new scenario checks. Reproduce both baseline browser failures and prove corrected outcomes. |
| 2. Patch-safe imports | P1. PoB version map and milestone 1. | A04 specific unsupported-tree errors, A07 release notice and version-aware comparisons. | Unsupported codes preserve the active build and explain when to retry. Version mismatch never creates a misleading diff. | Mutated fixture for an unknown version, known-code round trip, update dry run. |
| 3. Next step without AI | P1. Single-change path and honest preview semantics. | A05 rank bounded reachable passives with selectable objective, visible cost, alternatives and empty state. Keep Go live check separate (A06). | A real golden build earns three distinct measured choices when available without an AI key. User sees cost and one-step effect. | Native/WASM baseline, fixture browser and single what-if comparison. |
| 4. Make returning and comparing easy | P2. Stable restore, objective model. | A08 actual caps and config context, saved profile export and migration, extend skill/gear deltas. | Players can understand mismatches and keep their saved codes between devices. | Test custom caps, older persisted data, lossless import/export and changed config. |
| 5. Startup and access | P2. Browser workflow tests and bounds from baseline. | A09 lazy engine-heavy routes, review tree failure states, keyboard/screen-reader flow and responsive tables. | Lower first-load JavaScript while retaining worker behavior and readable layouts. | Repeat 390 px and desktop flows, keyboard and assistive tech checks, measure payload/time. |
| 6. Evidence-gated expansion | P3. Stable first five milestones, documented permitted sources. | A10 official trade deep links, economy snapshots, then a narrowly scoped export/sandbox investigation. | Prices show league and freshness. Sandbox exports only exactly measured copies. | Api contract and stale data tests, upstream versioned format tests. |

## Reassessment of the earlier plan

- **Retain M0–M3** as foundations, with added checks for UI-level accuracy and persistence.
  Keep the current static deployment, design system and guided navigation. Treat runtime
  porting, toolchains and pipeline work as maintenance of the foundation.
- **Park M4** until approved OAuth access exists. The tested copy/paste and profiles path
  comes first. Test the signed-in source flow with the owner when available.
- **Split M5–M6.** Build comparison and basic profiles already work in the preview.
  Invest in exact, local next decisions before population data or trade API work.
  Keep ranking bounded, by one stated objective and legal point cost.
- **Move M7–M10 behind a measured sandbox.** Full tree, gem, gear and configuration
  editors would duplicate mature PoB workflows. Start with visibility and exact exports.
- **Move essential M11–M12 work forward.** Correctness, browser accessibility,
  trustworthy labeling and resilience are release gates. Desktop parity remains a test
  of the pinned game version and explicit configuration.
- **Defer M13–M15.** A native wrapper, crafting simulator and replacement engine have no
  demonstration of a near-term blocker. Revisit only with real user evidence or missed
  performance budgets. Keep the separate homepage postponed.

## Audit checkpoint

Milestone 1 is complete in the audit branch. Milestones 2 and 3 have verified import,
comparison, release-check and passive-ranking implementations. Real-provider validation
remains open. Milestones 4 and 5 progressed through resistance gaps, mobile keyboard smoke
and deferred tree assets. The remaining verification and priority order are in the
[handoff](handoff.md).
