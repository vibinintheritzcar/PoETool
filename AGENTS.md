# Working on POETool

[Project brief](PROJECT_CONTEXT.md) explains the product. [Release plan](docs/plan.md)
is the live handoff. [Decision log](docs/decisions.md) records settled choices.
Use [the deploy runbook](docs/deploy.md) for CI, Cloudflare and rollback.

## Rules

- Keep Path of Building PoE2 as the source of calculated numbers. Preserve 100% parity
  with the pinned native reference. Put runtime fixes in our bridge or host, never in
  the vendored PoB checkout.
- Keep builds and profiles in the browser. AI is optional. Only OpenRouter may receive
  the player's key, over HTTPS, from the browser tab. Never request, handle, commit or
  log credentials. The owner provisions deployment and test secrets.
- Use pasted PoB codes, documented GGG formats and APIs, and the permitted poe.ninja
  economy API. Link to official trade. Keep scraping, trade automation, undocumented
  endpoints and writes to game folders out of the app.
- The app's job is to help a newer player choose and verify an upgrade. Keep editing
  in PoB or the game and revisit scope through [the decision log](docs/decisions.md).
- Branch, commit, push and open a PR. Never push to main. The owner merges unless they
  assign that step. Merging deploys production. Ask for credentials to be configured
  by the owner when necessary. Keep paid services and DNS changes outside routine PRs.
  Include the session’s co-author trailer in commits.

## Local commands

Use Node 22+, the pinned pnpm, Docker and Python 3.14+ with Pillow 13 for tree art. The
CI Node version is 24. With a fresh checkout, run:

```sh
pnpm install
pnpm pob2:fetch
pnpm engine:wasm
pnpm catalog:tree
pnpm catalog:art
pnpm engine:bundle
pnpm dev
```

Item pictures are committed in `apps/web/public/item-art/`. On patch day, after `pnpm pob2:fetch`,
run `pnpm catalog:items` to copy new ones from RePoE and commit the changes (D41).

The item checker (`#/items`, `apps/web/src/pages/ItemCheckerPage.tsx`) sends the game's copied
item text to `whatif` with `{ kind: "item", raw }`. host.lua's `whatifItem` measures it in every
gear slot it fits and lists lines PoB doesn't understand. Flasks and charms aren't measured yet.
The map check (`#/maps`, `apps/web/src/pages/MapCheckPage.tsx`) sends a copied waystone to `whatif`
with `{ kind: "map", raw }`. host.lua's `whatifMap` measures each mod alone and all together: player
mods as PoB custom modifiers, monster damage, crit and resistances as enemy mods, penetration as the
enemy settings, each on a fresh calculator with the configuration put back after. `MAP_RULES` holds
the game's wordings (from PoB's TradeSiteStats.lua); a mod PoB can't model is a plain-language note.
The crafting helper (`#/craft`, `apps/web/src/pages/CraftingPage.tsx`) sends `{ kind: "craft", slot }`
for an equipped piece or `{ kind: "craft", raw }` for a pasted one. host.lua's `craftItem` matches the
item's lines to PoB's affixes to count used prefixes and suffixes, then measures the best tier of each
group it could still gain (PoB's crafting-screen rules: type, group, base weight, item level) at a
middle roll. PoB's mod data has no real spawn weights, so the page gives no odds.
The "Check for new item pictures" workflow proposes RePoE changes daily on the `item-art-update`
branch, and PoB2 update PRs include their pictures (see docs/deploy.md).

Dev runs at `localhost:5180`. Keep `vendor/pob2` a real folder for Docker parity. After
editing `packages/engine/lua/host.lua`, run `pnpm engine:bundle` or copy it to
`apps/web/public/engine/host.lua` before testing the browser.

Before a PR, run `pnpm test`, `pnpm typecheck` and `pnpm --filter @poetool/web build`.
When engine code changes, also run `pnpm ref:imports` and `pnpm parity`. For browser
journeys, run the production preview on port 4173, then `node tools/browser/journey.mjs`
and `pnpm sweep`, then `node tools/browser/features.mjs` (badge, feedback form, item
cards, AI chat; OpenRouter and the feedback endpoint are stubbed). Use `SWEEP_ONLY=3` for a quick
corpus pass. `tools/browser/smoke.mjs` checks the live site after each deploy. The feedback
Worker (`worker/index.js`) can be run with `tools/deploy/node_modules/.bin/wrangler dev`. Format touched code with
Prettier at width 140. Use a file-edit tool for CSS and regex changes.

To see which OpenRouter free models exist and answer right now, run `node tools/ai/models.mjs`
(with `OPENROUTER_API_KEY` set, it also probes each one), or the manual "Check which free AI
models answer" workflow on `main`. Update `RECOMMENDED_FREE` (and `RECOMMENDED_PAID`) in `apps/web/src/ai/openrouter.ts`
from it (D36).

The site is a toolbox (D43, D44). `apps/web/src/app/tools.ts` lists every tool by group (Build,
Items, Maps & farming, Levelling); the header (`components/SiteHeader.tsx`), the phone menu and
the home page all read it, so a new tool is one entry there plus its route. Only list working
tools: a group with none is hidden. A tool with several views gets tabs in `components/ToolTabs.tsx`.
Ask AI in the header opens the chat panel (`components/ChatDock.tsx`).

Update the closest source of truth in the same PR. Player instructions go in the README,
status and handoff in the release plan, operations in the deploy runbook, and durable
decisions in the decision log. Keep the oldest audits in [the history index](docs/history.md).
