# Working on POETool

Instructions for any coding agent (Codex, Claude Code or others) and for people contributing.
Claude Code reads this file through [CLAUDE.md](CLAUDE.md).

## Read first

1. [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md): the one-page brief, the principles and the rules that don't bend.
2. [docs/decisions.md](docs/decisions.md): decisions D1–D33 and why. Don't reopen them without the owner.
   To change one, add a new entry that supersedes it.
3. [docs/plan-2026-12.md](docs/plan-2026-12.md): the plan of work and each item's status, and
   [MILESTONES.md §10](MILESTONES.md#10-immediate-next-steps) for the launch checklist.
4. [docs/guild-release.md](docs/guild-release.md): the current release checklist, and how to update PoB2.
5. [docs/deploy.md](docs/deploy.md): how deploys, previews and rollbacks work.
6. [December 6 product audit](docs/product-audit-2026-12-06.md): current findings and proposed fixes.
   The [earlier audit](docs/audit/README.md) is historical evidence.

## Workflow

- Branch → commit → push → pull request. CI runs parity, typecheck, the build and the browser sweep, and posts a
  preview link on the PR (`https://pr-<number>-poetool.<account>.workers.dev`). The owner merges,
  unless they hand a merge to the agent. Merging to `main` deploys https://poe2.ritzcar.dev.
- **Never push to `main`.** Never handle credentials (API keys, tokens, passwords): the owner sets
  secrets themselves. Don't enable paid services, and don't change DNS beyond the Worker's own
  custom-domain record.
- Ask the owner only for authentication or essential decisions.

## Before a pull request

- Run `pnpm typecheck` and `pnpm --filter @poetool/web build`.
- Run `pnpm parity` when anything under `packages/engine/` changes. Parity must stay at 100%.
- Run `pnpm test` (unit tests) and, after engine or host.lua changes, `pnpm ref:imports`.
- CI also runs the browser sweep (`pnpm sweep`, `tools/browser/sweep.mjs`): every golden build on
  every page. To run it locally, build the web app, serve it with
  `pnpm --filter @poetool/web exec vite preview --port 4173`, then `pnpm sweep` (add
  `SWEEP_CHANNEL=msedge` or `chrome` to use an installed browser; `SWEEP_ONLY=3` for a quick run).
- To test the AI advice without a browser: `node tools/ai/ask.mjs` (env `BUILD`, `QUESTION`, `GOAL`,
  `MODEL`, `OPENROUTER_API_KEY`). It loads and ranks a build in PoB and asks OpenRouter the way the AI
  panel does. Without a key it stops before the AI call. The owner runs it from GitHub with the
  "Ask the AI about a build" workflow (`ask-ai.yml`), which reads the `OPENROUTER_API_KEY` repository
  secret. Agents never see, set or ask for that key.
- Format with Prettier, `--print-width 140`.
- Edit CSS and regex escapes with a file-edit tool, not shell heredocs, which mangle backslashes.

## Keep the docs current

Work is shared between AI agents that start cold, so the docs are the project's memory (D10).
In the same pull request as the change, update whatever it made stale:

- [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) "Where we are", when a phase or the live state changes;
- [MILESTONES.md §10](MILESTONES.md#10-immediate-next-steps), when a next step is done or a new one appears;
- [docs/guild-release.md](docs/guild-release.md), the release checklist;
- [docs/deploy.md](docs/deploy.md), for anything about hosting, CI or secrets;
- the README, when what players see changes;
- [docs/decisions.md](docs/decisions.md), when you make a decision that future work should follow.

## Environment

- Node 22+, pnpm and Docker (Emscripten and the native LuaJIT parity check run in Docker). Python 3.14+
  with Pillow (`pip install pillow==13.0.0`) for the passive tree art.
- First run: `pnpm install`, `pnpm pob2:fetch`, `pnpm engine:wasm`, `pnpm parity`, `pnpm catalog:tree`,
  `pnpm catalog:art`, `pnpm engine:bundle`, then `pnpm dev`.
- To see what the engine returns for hover tooltips, run
  `node tools/ref/tooltip-probe.mjs <file with a PoB code> [passive ids]`.
- Docker can't follow a `vendor/pob2` that is a junction or symlink (a worktree sharing another
  checkout's copy), so run `pnpm parity` where `vendor/pob2` is a real folder.
- The dev server runs on port 5180. Port 5173 is taken on the owner's machine (Windows, PowerShell).
- The `gh` CLI is signed in as the repository owner on their machine.
