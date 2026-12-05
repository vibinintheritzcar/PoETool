# POETool: project context

*The one-page brief. Read this first; follow the links for depth. Updated 2026-12-05.*

## What it is

A friendlier build planner for **Path of Exile 2**, live at **https://poe2.ritzcar.dev**. A player
pastes their character (a Path of Building code), optionally picks the build they're aiming for,
and sees what's wrong, what's different and what to do next, in plain language. Every number
comes from **Path of Building PoE2's own engine, running unchanged in the browser**, and matches
desktop PoB exactly.

- **For:** players new to PoE 2, who may never have opened PoB. The owner's guildmates are the
  first users, from the 1.0 launch on 11 December 2026.
- **Free, no ads, no accounts, no telemetry.** Builds stay in the browser. A fan project, not
  affiliated with or endorsed by Grinding Gear Games, and the site must say so visibly.

## Principles

1. **Borrow the accuracy.** Numbers come from PoB2's engine. Never show an estimate as if it
   were exact.
2. **Deterministic first, AI second.** Core features work without an AI key. AI suggests and
   explains; PoB measures everything before a player sees it.
3. **Answer first, depth on demand.** Each screen leads with the one thing the player came for.
4. **Always a next step.**
5. **Patch day is a non-event.** We update the same day PoB2 does.

## How it works

- **Engine:** PoB2's Lua runs as WebAssembly in a Web Worker. The engine source is
  `packages/engine/lua/host.lua`; `apps/web/public/engine/host.lua` is a copy of it. Its string API
  is `load_code`, `summary`, `details`, `export_code`, `advice_context`, `whatif`, `rank`,
  `tooltip`, `missing`, `checkup` (the character check-up, D24), `apply` (steps together, exported as a PoB code, D26), `planner_build` (the in-game Build Planner file, D28), `stages` and `choose_stage` (a guide's stages, D29). `whatif` measures a change (a support gem, a passive and its path, a rare item)
  without changing the build. `rank` measures every candidate of one kind (supports, passives,
  a target's items, resistance fixes) for the ranked next steps (D23). `tooltip` builds PoB's own hover tooltip for a passive, an equipped
  item or a gem. `missing` lists what the build has that this PoB version doesn't know yet (D22).
- **App:** React 19, Vite and TypeScript, with a hash router, and PixiJS for the passive tree. One
  journey: character → target → plan. There are also tree, gear, skills, AI advice and feedback pages.
- **AI advice:** the player brings an OpenRouter key; free models are the default. One request per question.
  The model chooses only from options PoB lists, and each suggestion is measured with `whatif`
  before it becomes a plan step.
- **Hosting:** Cloudflare Workers static assets. A pull request gets a parity check, a build and
  a preview link; a merge to `main` deploys. See [docs/deploy.md](docs/deploy.md).

## Where we are

| Phase | Goal | State |
|---|---|---|
| P0 · Guild release | Guildmates can use it before 1.0 | Live since 5 Dec. **Feature freeze (D33):** only fixes and the human checks until five guildmates have used it |
| P1 · Launch week | PoB2 1.0 update, feedback, hardening | Next |
| **P2 · v0.2 "Next best step" (MVP)** | Upgrade engine, tiered diagnostics, sandbox, AI over ranked steps | Mostly done early: ranking (D23), check-up (D24), steps together (D26), pairs (D31), AI explains (D30) |
| P3 · Progression | Library (IndexedDB), alternatives, levelling stages, `.build` export | Stages (D29) and `.build` export (D28) done; library waits for evidence |
| P4 · Market | poe.ninja prices, trade-site links, budget constraint | Trade links done (D27); prices wait for evidence |
| ~~P5 · Editors~~ | ~~Tree, gems, items and config editors~~ | Dropped (D32): PoB and the game edit; we advise |

## Rules that don't bend

- **Never modify PoB's code.** Runtime differences are fixed in
  `packages/engine/native/patch-lua.py` or `host.lua`.
- **Parity stays 100%.** `pnpm parity` must match native PoB2 exactly before anything ships.
- **After editing `packages/engine/lua/host.lua`,** run `pnpm engine:bundle`, or copy it to
  `apps/web/public/engine/`, because the worker loads the public copy.
- **Permitted data sources only:**
  - pasted PoB codes;
  - GGG's documented APIs and file formats;
  - poe.ninja's economy API;
  - links to the trade site.
- **No** trade automation, scraping or writing to game folders.
- **Keys stay in the player's browser** (in the tab, until it closes) and go only to OpenRouter. A new
  outside service must be added to the Content-Security-Policy in `apps/web/public/_headers`.
- **Never use "Path of Exile" or "Path of Building" as our name or branding.**

## Where to look

- [docs/plan-2026-12.md](docs/plan-2026-12.md): **the plan of work**, with each item's status. The owner
  approved it on 5 December; Q1–Q4, S1–S4 and M1–M5 are done.
- [AGENTS.md](AGENTS.md): working rules for every coding agent (Codex reads it directly; Claude Code through CLAUDE.md).
- [docs/audit/](docs/audit/README.md): Codex's December audit, closed; what became of it.
- [docs/decisions.md](docs/decisions.md): the decisions, and why.
- [MILESTONES.md](MILESTONES.md): the long-range milestones and the launch checklist (§10).
- [apps/web/PRODUCT.md](apps/web/PRODUCT.md): users and purpose.
- [apps/web/DESIGN.md](apps/web/DESIGN.md): the design system.
- [docs/deploy.md](docs/deploy.md): deploys, previews, rollback.
- [docs/guild-release.md](docs/guild-release.md): the release checklist, and how to update PoB2.
- [docs/m0-report.md](docs/m0-report.md): engine findings and performance.

**Development:** Node 22+, pnpm, Docker, and Python 3.14+ with Pillow. Run `pnpm install`,
`pnpm pob2:fetch`, `pnpm engine:wasm`, `pnpm parity`, `pnpm catalog:tree`, `pnpm catalog:art`,
`pnpm engine:bundle`, then `pnpm dev` (http://localhost:5180).
