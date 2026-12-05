# POETool

A friendlier build planner for Path of Exile 2. Paste your character, pick the build you're
aiming for, and see what's different and what to change first, in plain language.
The numbers come from [Path of Building PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2)'s
own calculation engine, running unchanged in your browser.

**Use it:** https://vibinintheritzcar.github.io/PoETool/

Nothing to install and no account. Everything runs on your computer, in the browser tab;
builds you paste are kept in that browser only.

## How to use it

1. **Open your character.** Paste a Path of Building code. To get one for your character,
   use the *Import/Export* tab in Path of Building desktop, or a build site's
   "Path of Building" export.
2. **Pick a target build.** Paste the code from the guide you're following.
3. **Read the plan.** POETool lists the skill gems, passives and gear the target has that
   you don't, cheapest first, and shows how far your numbers are from the target's.

Want to look around first? Open the example: https://vibinintheritzcar.github.io/PoETool/#/plan?example=1

### What's real and what isn't yet

| Real, from your build | Not yet |
|---|---|
| Every stat, from PoB2's engine | Ranking changes by how much they help (needs the upgrade engine) |
| Resistance gaps and other problems | Account import (waiting on GGG's approval) |
| Gem, passive and gear differences from your target | Browsing popular builds, trade searches |

The example character and its numbered plan are made up to show how the full plan will work.

## Feedback

Something wrong, missing or confusing? Use **Send feedback** in the app, or
[open an issue](https://github.com/vibinintheritzcar/PoETool/issues/new/choose). The forms
ask for the details that make a report quick to act on.

## Development

Requirements: Node 22+, pnpm, and Docker (for the WebAssembly compiler and the native
reference runtime).

```powershell
pnpm install
pnpm pob2:fetch      # pinned PoB2 release (pob2.version) -> vendor/pob2
pnpm engine:wasm     # build the Lua runtime as WebAssembly
pnpm parity          # check WebAssembly == native LuaJIT on the golden corpus
pnpm catalog:tree    # passive tree catalogue for the UI
pnpm engine:bundle   # pack the engine and corpus into apps/web/public
pnpm dev             # http://localhost:5180
```

Pushing to `main` builds, checks parity and publishes the site
([.github/workflows/deploy.yml](.github/workflows/deploy.yml)). Updating to a new PoB2
release is one line; see [docs/guild-release.md](docs/guild-release.md#updating-to-a-new-pob2-release).

```
apps/web/            React app
packages/engine/     WebAssembly runtime: C glue, Lua host, TypeScript bridge
  lua/host.lua       boots PoB2 headless and exposes the string API
tools/pipeline/      fetch PoB2, build WebAssembly, bundle, extract tree
tools/ref/           native reference driver, corpus generator, parity runner
tests/golden/builds  golden corpus (one build per ascendancy, plus extras)
vendor/pob2/         pinned PoB2 checkout (not committed)
```

PoB's code is never modified. Any difference between LuaJIT and our runtime is fixed in
`packages/engine/native/patch-lua.py` or `packages/engine/lua/host.lua`, and the golden
suite must stay identical to native PoB2.

The plan: [MILESTONES.md](MILESTONES.md). Design system: [apps/web/DESIGN.md](apps/web/DESIGN.md).

POETool is a fan project, not affiliated with or endorsed by Grinding Gear Games.
Code: [MIT](LICENSE). Credits and third-party licenses: [NOTICE.md](NOTICE.md).
