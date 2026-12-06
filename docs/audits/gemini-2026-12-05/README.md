# Gemini audit, 5 December 2026: triage

Gemini audited the repository read-only and left these reports and a handoff. They describe
commit `36189c1`, **before** PRs #32–#36 and #42 landed, so many findings were already fixed when
Claude triaged them on 6 December. This page is the status of every finding against `main` plus
branch `gemini-followup`. The reports are kept as written (local paths removed); read this page
first.

| Report | Covers |
|---|---|
| [AUDIT_MASTER_INDEX.md](AUDIT_MASTER_INDEX.md) | Summary and finding index |
| [AUDIT_01_ENGINEERING_SECURITY.md](AUDIT_01_ENGINEERING_SECURITY.md) | Bugs, security, performance, architecture |
| [AUDIT_02_UI_UX.md](AUDIT_02_UI_UX.md) | Screens, navigation, accessibility |
| [AUDIT_03_PRODUCT_ROADMAP.md](AUDIT_03_PRODUCT_ROADMAP.md) | Competitors, feature ideas |
| [AUDIT_04_AI_ARCHITECTURE.md](AUDIT_04_AI_ARCHITECTURE.md) | AI advice and research ideas |
| [AUDIT_05_IMPLEMENTATION_PLAN.md](AUDIT_05_IMPLEMENTATION_PLAN.md) | Gemini's proposed order of work |
| [AGENT_HANDOFF.md](AGENT_HANDOFF.md), [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) | Gemini's handoff notes |

## Status

**Fixed before the audit was read** (on `main` by 6 December): BUG-001 (change character),
BUG-003, SEC-001, SEC-006, SEC-007, SEC-009, PERF-001, PERF-003, TEST-001, UI-001, NAV-001,
CALC-001 (steps are measured one at a time and together in PoB, D31), CALC-002, CALC-003, CALC-004
(calculation context), UX-001 (example, measured and AI results are labelled; general AI answers too, in this branch), UX-002, A11Y-002, ARCH-001 (profiles in IndexedDB), BUG-009
(pointer capture and `pointercancel`).

**Fixed in `gemini-followup`:**

| ID | Fix |
|---|---|
| BUG-002 | The plan's AI panel no longer re-opens on every render; it resets only when new advice arrives. |
| BUG-011 | Recommended free model IDs checked against OpenRouter's live list; the list is now a checklist (D36). |
| BUG-012 | Free models get room to think (`max_tokens` 16000, low reasoning effort) and one retry on an empty reply. |
| BUG-013 | `describeChange` no longer prints `+-50` when the old value was zero. |
| REL-001 | AI requests time out after two minutes with a plain message. |
| SEC-005 | Build facts are marked as data, never instructions, in the system prompt. |
| A11Y-004 | `--line-strong` raised to 3:1 against the background; `--dim` text already passed (5.6–6.3:1). |

**Won't fix, with reasons:**

| ID | Why |
|---|---|
| SEC-002 | `poetool.eval` in `host.lua` is needed by `tools/pipeline/extract-tree.mjs` and isn't in the worker's string API, so a page can't reach it. A comment now says so. |
| SEC-008 | The bundle is our own same-origin build output, served under the CSP; there's no untrusted bundle to parse. |
| STATE-001 | Worker calls are sequential and requests already abort; no reproduction of the race. |
| BUG-004/005 | The fallback base is rare and the result is still measured by PoB; revisit with the upgrade engine. |
| UX-004 | The "Coming soon" stubs it describes are gone. |

**Follow-ups, deferred by the D33 feature freeze** (pick up after the guild has used the tool):

- **Engine hardening:** SEC-003 (check `malloc` in `pt_api.c`), SEC-004 (Lua instruction-count
  hook), BUG-006/007/008 (`whatifGem` restore order, support compatibility, impossible gear).
  These need a WASM rebuild and a parity run.
- **AI:** AI-001 (send armour, evasion and spirit; the `Stats` type doesn't carry them yet),
  AI-002/003 (multi-turn and wider actions), AI-004 (show `usage`), AI-005 (patch-synced game data
  from `vendor/pob2/src/Data/` to ground general answers, see D37), AI-006 (an eval set).
  `tools/ai/models.mjs` covers part of AI-006: which free models answer at all.
- **Accessibility:** A11Y-001 (skip link; two pages lack an `<h1>`), A11Y-003 (tree keyboard
  access is partial).
- **Robustness:** BUG-010 (Lab page listener), BUG-014 (storage/clipboard rejections),
  BUG-015 (duplicate keys), MOB-001 (Lab/Tree/Target on phones), UX-003.
- **Architecture:** DATA-001 (diff omits jewels, flasks, charms, swaps), BUILD-001 (build
  revision IDs), PERF-002, SCALE-001 (one worker), ARCH-002 (copy of `host.lua`: `pnpm
  engine:bundle` does it; a CI check would catch drift).

**Roadmap ideas (AUDIT_03, AUDIT_05):** most already match the plan (upgrade engine, sandbox,
library, `.build` export, poe.ninja prices). "Ask about this" buttons on items and skills and a
guild build library are new; they wait for D33 to lift. The research assistant via
`api.ritzcar.dev` and poe2wiki would add outside services and a server, which D16/D20 rule out
without a new decision.
