# POETool

A friendlier build planner for Path of Exile 2. Paste your character, pick the build you're
aiming for, and see what's different and what to change first, in plain language.
The numbers come from [Path of Building PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2)'s
own calculation engine, running unchanged in your browser.

**Use it:** https://poe2.ritzcar.dev

Nothing to install and no account. Everything runs on your computer, in the browser tab;
builds you paste are kept in that browser only (unless you ask for AI advice, below).

## How to use it

1. **Open your character.** Choose **Get my character code** for instructions to copy a code from
   poe.ninja or Path of Building desktop. Paste the code to open your character.
2. **See my next upgrade.** The plan starts with an important issue or one measured change.
   Open **Other upgrades and goals** to see more options. Add a guide from **Compare with a guide**
   when you want a target. The comparison shows the imported calculation settings.
3. **Verify the change.** After upgrading in the game, choose **Refresh my character**, then
   paste a fresh code to compare the new and previous snapshots.

The import page opens empty. **Quick walkthrough** offers optional first-visit help, and
**Settings → Replay walkthrough** reopens it. The example is available from Settings in a
separate practice tab. **Build profiles** saves a named character,
its target, and checklist progress. **Back up saved profiles** downloads or restores a
local backup for another browser. Keep backups private if you use personal build codes.

On the passive tree, search by name or modifier text. Use **Tab** to reach the results,
**Enter** to inspect one, and **Escape** to return to the search field.

### AI advice

AI advice runs on [OpenRouter](https://openrouter.ai) with your own account. Set it up under
**AI advice**.

- **Free models:** a free OpenRouter account is enough, no credit needed. OpenRouter allows
  20 free questions a minute and 50 a day (1,000 a day once you've bought $10 of credit).
  Answers are simpler, and some free models need permission in your OpenRouter privacy settings.
- **Low-cost models:** look just below the free models. DeepSeek and Muse Spark 1.3 Contributor
  appear near the top when OpenRouter offers them.

"Connect with OpenRouter" makes a key just for POETool with a spending cap. Your key stays in
that browser tab (a reload keeps it, closing the tab clears it) and goes only to OpenRouter over HTTPS.
When you ask, OpenRouter receives your
question and a summary of your character and target. Contributor models can use that data for training.

### What's real and what isn't yet

| Real, from your build | Not yet |
|---|---|
| Stats measured by PoB2's engine | Account import (waiting on GGG approval) |
| Resistance gaps and other problems | In-app economy prices |
| Your next steps, ranked: supports, passives, your target's items and resistance fixes, each measured by PoB2's engine | Browsing popular builds, trade searches |
| A character check-up for mistakes no single upgrade fixes (attributes, reservations, gem levels) | |
| Steps tried together in PoB2's engine, and the changed build as a PoB code | |
| Gem, passive and gear differences from your target | |
| AI-suggested steps, each measured by PoB2's engine | |
| Path of Building's hover details for passives, gear and gems, with what each adds or costs you | |
| A note when your build has items, gems or passives newer than POETool's Path of Building, which its numbers leave out | |

The example is two real builds (a Titan and a Warbringer target), calculated by PoB2's engine like any pasted build.

## Feedback

Something wrong, missing or confusing? Use **Send feedback** in the app, or
[open an issue](https://github.com/vibinintheritzcar/PoETool/issues/new/choose). The forms
ask for the details that make a report quick to act on.

## Development

Requirements: Node 22+, pnpm, Docker (for the WebAssembly compiler and the native
reference runtime), and Python 3.14+ with Pillow (`pip install pillow==13.0.0`) for the tree art.

```powershell
pnpm install
pnpm pob2:fetch      # pinned PoB2 release (pob2.version) -> vendor/pob2
pnpm engine:wasm     # build the Lua runtime as WebAssembly
pnpm parity          # check WebAssembly == native LuaJIT on the golden corpus
pnpm catalog:tree    # passive tree catalogue for the UI
pnpm catalog:art     # passive tree icons and frames from PoB2's art
pnpm engine:bundle   # pack the engine and corpus into apps/web/public
pnpm dev             # http://localhost:5180
```

Pull requests get a preview link; merging to `main` checks parity and deploys
https://poe2.ritzcar.dev on Cloudflare ([docs/deploy.md](docs/deploy.md)). Updating to a new PoB2
release is one line; see [docs/guild-release.md](docs/guild-release.md#updating-to-a-new-pob2-release).

```
apps/web/            React app
packages/engine/     WebAssembly runtime: C glue, Lua host, TypeScript bridge
  lua/host.lua       boots PoB2 headless and exposes the string API
tools/pipeline/      fetch PoB2, build WebAssembly, bundle, extract tree
tools/ref/           native reference driver, corpus generator, parity runner, tooltip probe
tests/golden/builds  golden corpus (one build per ascendancy, plus extras)
vendor/pob2/         pinned PoB2 checkout (not committed)
```

PoB's code is never modified. Any difference between LuaJIT and our runtime is fixed in
`packages/engine/native/patch-lua.py` or `packages/engine/lua/host.lua`, and the golden
suite must stay identical to native PoB2.

The plan: [MILESTONES.md](MILESTONES.md). Design system: [apps/web/DESIGN.md](apps/web/DESIGN.md).

POETool is a fan project, not affiliated with or endorsed by Grinding Gear Games.
Code: [MIT](LICENSE). Credits and third-party licenses: [NOTICE.md](NOTICE.md).
