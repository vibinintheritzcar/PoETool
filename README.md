# POETool

A friendlier build planner for Path of Exile 2. Paste your character, pick the build you're
aiming for, and see what's different and what to change first, in plain language.
The numbers come from [Path of Building PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2)'s
own calculation engine, running unchanged in your browser.

**Use it:** https://poe2.ritzcar.dev

Nothing to install and no account. Everything runs on your computer, in the browser tab;
builds you paste are kept in that browser only (unless you ask for AI advice, below).

## How to use it

1. **Open your character.** Open **Get your Path of Building code** on the start page. You can
   copy a code from your character on poe.ninja without installing anything, or use
   *Import/Export Build* in Path of Building desktop. To import or refresh your character,
   paste the copied code outside a text field on any POETool page.
2. **Pick a target build.** Paste the code from your guide, or use the poe.ninja link to find one.
3. **Read the plan.** POETool compares skill gems, passives and gear, including different
   rolls on matching item modifiers. The plan flags any equipped gear, active gems or
   passives the bundled Path of Building engine leaves out. Use **Find your next
   passive** to measure options for damage or toughness with your planned point budget.
4. **Ask for advice (optional).** On the plan, ask "What should I do next to get stronger?".
   An AI model suggests changes, Path of Building measures each one on your build, and the
   ones that work become steps you can preview and tick off. You don't need a target for this.

Use **Paste or switch build** on your character page to open another code. In **Build profiles**,
you can name and save the current character and its pasted target, then reopen the pair later
in the same browser. After copying a newer code from poe.ninja or Path of Building, paste it
and choose **Update from current** on the saved profile.

On the passive tree, search by name or modifier text. Press **Tab** to reach the results
and **Enter** to center the tree on a passive and read its modifiers. Press **Escape**
to close the results and return to the search field.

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

Want to look around first? Open the example: https://poe2.ritzcar.dev/#/plan?example=1

### What's real and what isn't yet

| Real, from your build | Not yet |
|---|---|
| Every stat, from PoB2's engine | Measuring several changes together (the sandbox) |
| Resistance gaps and other problems | Account import (waiting on GGG's approval) |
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
