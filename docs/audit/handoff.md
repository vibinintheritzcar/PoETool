# Remaining issues and resume point

The two-pass audit is complete for this development session. Read the
[implementation log](log.md), [final report](report.md), and
[roadmap](roadmap.md) before continuing. The audit was done on `codex/project-audit`, on top
of the combined preview at `2fd3f63`. It reached `main` with the review fixes from the
`codex-review` branch: these docs moved into `docs/audit/`, and the OpenCode Go option was hidden
(D17), then removed (D20 in [decisions](../decisions.md)). OpenRouter is the only AI provider.
Baseline findings A01–A10 are defined in the [audit](findings.md#tracked-findings).

## Next five tasks

1. **Validate live provider access and the signed-in paste handoff (P1, A06).** Use the
   preview and the owner's own accounts to validate OpenRouter OAuth and the poe.ninja
   character copy flow (both are on the owner's checklist in docs/guild-release.md). Cloud egress is restricted.
   Ask for authorization only if an operation requires the owner's account.
2. **Check launch compatibility with the next PoB2 stable tag (P1, A07).** The watcher
   runs daily on `main`. Builds with content newer than the pin now get a note (D22). Use the release checklist,
   verify new content against native PoB, and extend coverage before updating the pin.
3. **Show calculation assumptions and add measured target swaps (P2, A08).** Start with
   skill group, enemy/config context, and gear comparison. Keep independently measured
   alternatives separate until a PoB-backed sandbox can apply and export the exact combination.
4. **Add profile export/import and broader browser checks (P2).** Verify browser storage
   limits, corrupt records, concurrent loads, keyboard navigation and screen reader state.
   Browser smoke checks currently run locally. Move representative journeys into CI with a
   pinned Chromium runner.
5. **Benchmark low-memory devices and validate permitted discovery inputs (P2/P3, A09/A10).**
   Measure cold worker boot and tree navigation on representative devices. For later economy
   work, check the supported dataset, freshness and permitted use before calling a new API.

## Passive search follow-up

- `codex/passive-search-keyboard` adds selectable main-tree results with modifiers and
  allocation state. It uses the same catalogue matching as the canvas rings. `Tab`
  reaches results, `Enter` selects and centers a passive, and `Escape` returns to search.
  Browse more matches with **Show more passives**. The result list loads from the
  catalogue independently of the canvas.
- The next comparison task is to show the two builds' calculation context and measure
  a single target item swap in PoB. Continue from the latest `main` after reviewing
  the open audit and comparison PRs (#13 and #14).
- Still open for tree usability are screen reader and iOS Safari checks, and testing
  long pointer tooltips. Passive search covers the main tree.

## Rollback and known boundaries

- A01–A03 had verified P0 failures and now have locally verified fixes. A04, A05 and the
  version-check and release-watch portions of A07 also passed local checks. A08 and A09
  are partial milestones, and A10 has an external handoff only.
- Begin follow-up development from the audited branch. Git checkpoints include
  `2fd3f63` (combined preview baseline), `8d0864e` (Pass 1), `6b5837f` (P0 repair),
  and `2a5e5e6` (patch checks and passive ranking). Retain existing local or user changes
  when reverting. Review the open stacked PRs before changing their bases.
- The benchmark corpus is synthetic and pinned. Live 1.0 builds, paid provider calls and
  the economy API still need separate evidence. Credentials stay in the player's browser.
