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
**Settings → Replay walkthrough** reopens it. **Try the example** (on the import page and in
Settings) opens a practice build that never touches your own; **Back to my build** leaves it. **Build profiles** saves a named character,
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

You can inspect gear, skills and passives, compare with a guide, and test
several changes together before copying the resulting PoB code. Gear steps can
open official trade. A guide can be downloaded for the in-game Build Planner
with the supported fields.

## Feedback

Something wrong, missing or confusing? Use **Send feedback** in the app, or
[open an issue](https://github.com/vibinintheritzcar/PoETool/issues/new/choose). The forms
ask for the details that make a report quick to act on.

## Development

See [AGENTS.md](AGENTS.md) for setup, verification and working rules,
[the release plan](docs/plan.md) for current work, and [the deploy runbook](docs/deploy.md)
for CI, previews and updating Path of Building.

POETool is a fan project, not affiliated with or endorsed by Grinding Gear Games.
Code: [MIT](LICENSE). Credits and third-party licenses: [NOTICE.md](NOTICE.md).
