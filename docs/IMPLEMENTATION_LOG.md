# Implementation log and handoff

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
