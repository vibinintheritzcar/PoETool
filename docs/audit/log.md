# Implementation log and handoff

## 2026-12-05 · Follow-up on Claude's merged work

- Reviewed `main` at `cd5f1c6` and recorded comparison, partial-build and accessibility
  findings in the [follow-up audit](followup.md). See the [handoff](handoff.md) for priorities.
- Rebuilt tree assets with Python 3.14 and Pillow 13 in a temporary environment. Five Node
  tests, 27/27 native parity, import and tooltip checks, type checking and production build passed.
- Chromium exercised the main routes at 320, 390 and 1,280 px, with touch or keyboard item
  tooltips and the art-backed tree. Updated the smoke assertion for Claude's newer-tree wording.

## 2026-12-05 · Audit started

- Branch `codex/project-audit` started at `2fd3f63` (the combined build-profiles and OpenCode
  preview). Use this commit for before-and-after comparisons. GitHub's deployed `main` can differ.
- The owner requested a two-pass audit with evidence, a revised roadmap, actual implementation,
  and a handoff that can survive interrupted usage. Pass 1 is in progress. Product changes are
  pending baseline validation and prioritization.
- The benchmark for mechanics is the sibling PoE 2 edition of Path of Building Community Fork,
  pinned by `pob2.version`. Use poe.ninja for discovery and economy comparisons. Record separately
  what can be verified from official documentation and what can be tested directly.
- Resume by capturing the baseline commands in `BASELINE_RESULTS.md`, tracing the player journey,
  and reviewing the release and roadmap documents. Follow the existing browser-only privacy
  model for the audit and use corpus builds and synthetic credentials for local checks.

## 2026-12-05 · Pass 1 complete

Baseline, competitor evidence, decisions, prioritized findings and revised milestones are
recorded in the five Pass 1 documents. Preserve the pinned calculator and focus on true
current stats, safe storage, and measurable local guidance. Pass 2 starts with A01–A03.
The browser reproductions are in `/tmp/poetool-audit-browser.py` on this machine and
documented in the baseline for a fresh checkout.

## 2026-12-05 · Pass 2, milestone 1 verified

- A01 separated imported stats from plan progress. Current stats keep the imported PoB values.
  Individual AI steps carry before and after snapshots. The example retains its scripted totals.
  In Chromium, marking the two alternative rings done kept life at 1,787.
- A02 preserves persisted codes and progress on failed restore, adds a retry from the shell,
  and ignores results superseded by a newer selection. Worker failure rejects pending calls.
  A blocked bundle left the saved code intact, and retry reopened the same build with both
  checklist entries retained.
- A03 compares both runtimes against the fixture list. The comparator rejects empty corpora,
  missing or unexpected outputs, and zero compared values. Added `pnpm test` to PR and deploy
  CI. Both new test cases passed. Re-comparing the baseline outputs still passed all 27 fixtures.
- TypeScript checks, web build and a frozen install passed before the checkpoint.
  Next is A04, then a no-key passive ranking using the existing PoB measurement path.

## 2026-12-05 · Pass 2, patch handling and local rankings verified

- A04 checks the imported tree version against the pinned PoB2 catalog before loading a code.
  Unsupported and invalid codes leave the current build intact. The import smoke in both CI
  workflows verifies rejection and a valid import/export round trip.
- A05 adds point-budgeted, deterministic passive ranking for damage or toughness, based on
  gain per point. Results show actual before and after values from individual PoB what-ifs.
  Chromium measured three damage options in 1.87 s on the golden Infernalist, also found three
  toughness options, and navigated to an option on the tree. It made no provider requests.
  The card fit a 390 px viewport.
- A07 suppresses comparisons across tree versions and older allocations on the latest
  catalog. Chromium imported a supported 0.4 target and displayed its numeric comparison
  without a misleading passive diff. The read-only daily release workflow checks GitHub's
  stable release. The local check reported v0.23.1 current. A scheduled run needs the workflow
  on the default branch.
- Four Node tests, the import smoke, TypeScript, the web build and 27/27 native parity passed.
  Next check A09 startup cost. A06 requires a live provider account. A08 remains separate.

## 2026-12-05 · Keyboard passive search

- The main tree now offers native search result buttons with a separate live match
  count and inline modifier details. Selecting a result centers and marks it on the
  canvas. Opening more results moves focus to the first new match.
- Chromium verified keyboard selection, modifier text, loading more matches, Escape
  focus return, a zero-result query, and canvas centering at 320, 390 and 1280 px.
  Node tests, type checking and the production build also passed.

## 2026-12-05 · Pass 2, performance and stat presentation

- A08 now uses PoB's reported resistance gaps for diagnostics, budgets and AI context.
  The import/what-if runner passed a custom maximum lightning resistance case. Unknown
  stats no longer become zero in the comparison views. Rich configuration and editors remain
  open.
- A09 splits the tree and engine lab out of the entry bundle. Production JavaScript fell
  from 633.98 kB to 347.99 kB. Chromium confirmed the heavy routes load on demand and a
  failed chunk leaves the shell usable. The mobile passive ranking works with keyboard
  activation. Screen reader, contrast and low-memory budgets still need dedicated passes.
- A10 replaces the disabled target-browse control with a public poe.ninja link and keeps
  copying a code as the handoff. There is no new economy or ladder integration.
- Added `tests/browser/audit_smoke.py` for a new agent to repeat the important browser checks.
  [AUDIT_REPORT.md](report.md) summarizes both passes. Resume at
  [REMAINING_ISSUES.md](handoff.md).

## 2026-12-05 · Build comparison follow-up

- Matched gear modifiers first by exact text and then by an unambiguous numeric roll
  template. Verified range rolls, duplicates, different units, item base changes,
  same-unique rolls and gear data availability with `pnpm test`.
- Displayed missing content for both builds in the Upgrade plan. `pnpm ref:imports`
  checks that an unknown active gem is reported and the same gem is omitted from the
  warning when disabled. Engine parity passed for all 27 fixtures.
- The Chromium smoke suite verified both disclosure roles and exact roll values at
  390 px, along with plan recovery, passive ranking, and reopening a saved profile.
