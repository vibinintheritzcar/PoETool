# POETool

**A friendlier build planner for Path of Exile 2.** Paste your character, pick the build you're
aiming for, and see what's wrong, what's different and what to change first, in plain language.

[![Open POETool](https://img.shields.io/badge/open-poe2.ritzcar.dev-e0913f)](https://poe2.ritzcar.dev)
[![CI](https://github.com/vibinintheritzcar/PoETool/actions/workflows/ci.yml/badge.svg)](https://github.com/vibinintheritzcar/PoETool/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Use it at [poe2.ritzcar.dev](https://poe2.ritzcar.dev).** Free, nothing to install, no account,
no ads, no tracking.

![POETool's upgrade plan for the example build: an urgent fix first, then the best measured upgrade](docs/images/upgrade-plan.png)

## Why POETool

- **Exact numbers.** Every number comes from
  [Path of Building PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2)'s own
  calculation engine, running unchanged in your browser as WebAssembly. It matches desktop Path
  of Building, and that's checked on every change.
- **Answers first.** Each page leads with the one thing you came for: the problem to fix, the
  best upgrade, the difference from your target. The detail is a click away.
- **Every step measured.** Upgrades are ranked by what they actually do to your character in Path
  of Building, not by rules of thumb.
- **Your builds stay with you.** Everything runs in the browser tab. Builds you paste are kept in
  that browser only.

## Features

- **Upgrade plan:** urgent problems first (missing attributes, uncapped resistances), then
  upgrades ranked by measured gain, each with the item or passive to get and a link to the
  official trade site.
- **Compare with a guide:** paste the build you're aiming for and see every difference in gear,
  skills and passives, with calculation settings shown side by side.
- **Try changes together:** combine several steps, see the result in Path of Building, and copy
  the new build code.
- **Passive tree, gear and skills** as Path of Building shows them, with search on the tree.
- **Build profiles:** save named characters with their target and progress, and back them up.
- **Optional AI advice** with your own [OpenRouter](https://openrouter.ai) key: ask what to do
  next or anything about the game. Build suggestions are measured in Path of Building before they
  join your plan.

## How to use it

1. **Open your character.** Choose **Get my character code** for instructions to copy a code from
   poe.ninja or Path of Building desktop, then paste it.
2. **See your next upgrade.** The plan starts with the most important fix or the best measured
   change. Add a guide from **Compare with a guide** when you have a target.
3. **Check your progress.** After upgrading in the game, choose **Refresh my character** and paste
   a fresh code to compare the new snapshot with the last one.

No code yet? **Try the example** on the import page opens a practice build that never touches
your own.

## AI advice (optional)

AI advice uses your own OpenRouter account. Add a key in the app's AI settings.

- **Free models** work with a free account and no credit. OpenRouter allows 20 free questions a
  minute and 50 a day (1,000 a day once you've bought $10 of credit). Free models are shared and
  can be busy.
- **Low-cost models** such as DeepSeek Flash cost well under a cent a question.

"Connect with OpenRouter" creates a key just for POETool with a spending cap. The key stays in
your browser tab and goes only to OpenRouter. When you ask, OpenRouter receives your question and a
summary of your character and target; the model's provider terms apply.

## Privacy

- No accounts, analytics or ads. The site sets no tracking cookies.
- Builds, profiles and settings are stored in your browser.
- The only outside service the app talks to is OpenRouter, and only when you ask the AI.
- If you send a report with the feedback form, it's posted as a public GitHub issue with the page and
  version (and your build code only if you tick the box). The site keeps no copy.

## Feedback

Something wrong, missing or confusing? Use **Send feedback** in the app (no account needed), or
[open an issue](https://github.com/vibinintheritzcar/PoETool/issues/new/choose). The forms ask for
the details that make a report quick to act on. Security issues: see [SECURITY.md](SECURITY.md).

## How it's built

| Part | Technology |
|---|---|
| Calculations | Path of Building PoE2's Lua, compiled with Lua 5.2 to WebAssembly, in a Web Worker |
| App | React 19, TypeScript, Vite; PixiJS for the passive tree |
| Hosting | Cloudflare Workers static assets, with a preview for every pull request |
| Checks | Parity against native Path of Building, type checks, unit tests and a browser sweep of real builds in CI |

## Development

Requires Node 22+, pnpm and Docker.

```sh
pnpm install
pnpm pob2:fetch
pnpm engine:wasm
pnpm catalog:tree
pnpm engine:bundle
pnpm dev          # http://localhost:5180
```

See [AGENTS.md](AGENTS.md) for setup, verification and working rules,
[the release plan](docs/plan.md) for current work, [the decision log](docs/decisions.md) for why
things are the way they are, and [the deploy runbook](docs/deploy.md) for CI, previews and updating
Path of Building.

## Credits and license

POETool's code is under the [MIT license](LICENSE). Path of Building Community and the other
third-party components keep their own licenses; see [NOTICE.md](NOTICE.md).

POETool is a fan project. It is not affiliated with or endorsed by Grinding Gear Games. Path of
Exile and Path of Exile 2 are trademarks of Grinding Gear Games.
