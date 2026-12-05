# PoETool audit report

December 5, 2026. Baseline `2fd3f63`. This branch builds on the combined profiles and
AI provider preview. The audit preserves existing production deployment and the owner
merge workflow.

## Executive summary

The pinned PoB2 calculator matched native LuaJIT, while the application could show
unsupported plan totals, discard a saved character on a temporary outage, and pass an
empty parity run. The implementation fixes those three release risks before extending
the product. A player can now compare their own build and get three measured passive
alternatives when the data supports them, using a local calculation and no AI key.

## Plan reassessment

Retain PoB2 as the calculator, the browser-only model, the static site, and the guided
character-to-plan workflow. Bring exact UI results, recovery, update monitoring and
keyboard-usable local guidance forward. Keep named profiles, external account handoffs,
and optional AI. Defer ladder indexing, the full editor, a desktop wrapper and a
parallel calculator until their dependency and value cases are established. The
[revised roadmap](IMPROVEMENT_ROADMAP.md) supersedes the older execution order.

## What changed

| Area | Verified outcome |
|---|---|
| Plan correctness | Two alternative Ring 1 replacements no longer create a combined life total. A selected preview uses PoB's isolated measurement. Marking changes done preserves the imported life total of 1,787. |
| Saved builds | A blocked engine bundle no longer erases the stored character code or checklist. Retry reopened the same build. The worker rejects pending calls when it stops. |
| Release testing | Parity requires real fixture coverage on both runtimes. Automated tests cover missing, extra and empty outputs. The WASM import smoke verifies an unsupported tree failure, preservation of the loaded build, and a valid code round trip. |
| Patch and tree versions | An unknown tree version gets a clear import message. A supported older build compares stats, gems and equipment while withholding mixed-version passives. The read-only daily release check reported v0.23.1 current. |
| No-key passive planning | Ranked three measured alternatives on the production build in 1.81 s for damage and 0.83 s for toughness. The results use a stated point budget, show before and after values, and link to the tree. |
| Stat projection | Resistance gaps are taken from PoB. In the golden ring test, increasing maximum lightning resistance changed the gap from 25 to 30 points without changing current resistance. Unknown comparison values display as unavailable. |
| Browser startup | The production entry JavaScript dropped from 633.98 to 347.99 kB (45%). The initial route loaded neither the tree bundle nor the engine assets. Chromium loaded the deferred tree on navigation and kept navigation and reload available when the tree chunk was blocked. |
| Discovery handoff | The target form links to poe.ninja and explains where to paste a copied code. Build calculations and storage stay in the browser. |

## Verification

- Five Node tests passed, covering parity coverage, ranking, versioned comparison and resistance gaps.
- Native LuaJIT and WASM matched **27/27 golden builds and 24,433 output values exactly**.
- WASM import and export checks, TypeScript, frozen install, and production web build passed.
- Chromium covered the real engine, two AI alternatives with a mocked provider, restore after
  a blocked download, unsupported and mixed tree versions, keyboard-driven ranking, mobile
  layout, navigation into the tree, and reopening both builds in a saved profile after a
  replacement and reload. Final browser QA used the production build.
- Registry audit returned zero known production dependency advisories.
- On local Chromium, observed cold imports remained roughly six seconds. The payload reduction
  is measured. A reliable real-world or low-memory speed improvement remains to be established.

For a fresh checkout, install with the cloud environment's setup, then run:

```sh
pnpm test
pnpm typecheck
pnpm ref:imports
pnpm parity
pnpm catalog:tree
pnpm engine:bundle
pnpm --filter @poetool/web build
pnpm dev
```

The independent browser smoke uses Python Playwright and Chromium. In Cloud, run
`PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium python3 tests/browser/audit_smoke.py`.
Set `POETOOL_TEST_URL` to run against a local production preview. The suite supplies its
own synthetic provider response and credentials. It needs the pinned generated public assets.

## Position and remaining work

POETool now offers a version-aware, guided next-step flow around the PoB calculation
engine. PoB desktop still has richer build editing, conditional configuration and calculation
breakdowns. Poe.ninja still leads discovery, ladder filtering, aggregate statistics and market
history. These deeper capabilities are most valuable as handoffs in the current product.

The [competitive matrix](COMPETITIVE_ANALYSIS.md) records where that judgment is based on direct
code and fixture checks versus prior sourced evidence. The [handoff](REMAINING_ISSUES.md)
records the next five tasks. Live provider behavior and signed-in poe.ninja use remain
unverified. The three demonstrated P0 defects have verified fixes.
