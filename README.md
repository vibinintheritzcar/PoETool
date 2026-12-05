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
3. **Read the plan.** POETool lists the skill gems, passives and gear the target has that
   you don't, and shows how far your numbers are from the target's. Use **Find your next
   passive** to measure options for damage or toughness with your planned point budget.
4. **Ask for advice (optional).** On the plan, ask "What should I do next to get stronger?".
   An AI model suggests changes, Path of Building measures each one on your build, and the
   ones that work become steps you can preview and tick off. You don't need a target for this.

Use **Paste or switch build** on your character page to open another code. In **Build profiles**,
you can name and save the current character and its pasted target, then reopen the pair later
in the same browser. After copying a newer code from poe.ninja or Path of Building, paste it
and choose **Update from current** on the saved profile.

### AI advice

Choose [OpenRouter](https://openrouter.ai) or [OpenCode Go](https://opencode.ai/console/go) under
**AI advice** and use your own account.

- **Free models:** a free OpenRouter account is enough, no credit needed. OpenRouter allows
  20 free questions a minute and 50 a day (1,000 a day once you've bought $10 of credit).
  Answers are simpler, and some free models need permission in your OpenRouter privacy settings.
- **Low-cost models:** look just below the free models. DeepSeek and Muse Spark 1.3 Contributor
  appear near the top when your provider offers them.
- **OpenCode Go:** paste a Console API key with access to request models. Calls use your Go plan.
  OpenRouter is the free option in POETool.

"Connect with OpenRouter" makes a key just for POETool with a spending cap. Keys stay in
tab memory until you reload or close the page, and go only to their own provider over HTTPS.
When you ask, the selected provider receives your
question and a summary of your character and target. Contributor models can use that data for training.

Want to look around first? Open the example: https://poe2.ritzcar.dev/#/plan?example=1

### What's real and what isn't yet

| Real, from your build | Not yet |
|---|---|
| Every stat, from PoB2's engine | Ranking every possible change by how much it helps (the upgrade engine) |
| Resistance gaps and other problems | Account import (waiting on GGG's approval) |
| Gem, passive and gear differences from your target | Browsing popular builds, trade searches |
| AI-suggested steps, each measured by PoB2's engine | |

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

Pull requests get a preview link; merging to `main` checks parity and deploys
https://poe2.ritzcar.dev on Cloudflare ([docs/deploy.md](docs/deploy.md)). Updating to a new PoB2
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
