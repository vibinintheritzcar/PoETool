# Release plan and handoff

The goal is a player who can paste a character, understand a useful upgrade
within one minute and return with a refreshed build. Keep the workflow focused
until five guildmates have used it. See [D33](decisions.md#d33--focus-one-job-no-new-features-until-the-guild-has-used-it).

## Direction: a full PoE2 helper (D40, D41)

POETool grows into a PoE2 helper centred on the player's character. After the guild
has used the site (D33's freeze), build in this order: item checker (paste an item from
the game), map mod check, crafting helper, levelling guide. Item pictures need an
extraction tool that reads a local game install at build time (D41); GGG's image server
only serves signed links, so they can't be linked by path.

## Current review

[PR #34](https://github.com/vibinintheritzcar/PoETool/pull/34) (Codex) covers an empty
first visit, optional walkthrough and Settings replay, simpler plan, safe target
replacement, calculation context, profile backup, refresh comparisons and
credential hardening. The active character must survive an invalid or unsupported paste.

Claude's review follow-up (branch `polish-after-codex`, on top of #34, #35 and #33):

- **The example is back on the import page** ("No code yet? Try the example"). It opens
  in the same tab as a practice view that never saves, with **Back to my build** to leave.
  A new player with no code could otherwise only reach it through the first-visit walkthrough.
- **The plan always shows the best measured upgrade**, under an urgent check-up finding
  ("Fix this first" → "Then your best upgrade"). Before, an urgent finding hid every ranked step.
  The rest are under "N more upgrades · ranked for …".
- The character page opens its check-up when a finding is urgent, so the verdict and the list agree.
- Each page opens at its top on phones (the `.main` scroller kept the last page's position).
- The fan-project notice (not affiliated with or endorsed by GGG) is visible on the import page
  and in Settings. It was missing from the site. The tab title no longer says "Engine spike".
- Profile backup and the refresh comparison were added during the D33 freeze. They stay for
  now; the owner decides whether they count as fixes.

The branch also separates CI builds from publishing, pins dependencies, scans
for secrets and sets import limits. Previews stay on the `poetool` Worker with the existing
token (D35), so nothing new needs setting up; the first preview link appears on the PR after
this one, because the preview job uses the base branch's publishing tool. GitHub returned HTTP 403 for
administrative changes: the owner can still protect main and enable
alerts and private reporting.

## AI chat and item cards (branch `ai-chat-items`, on top of `gemini-followup`)

- **Ask AI chat** on every page (D38): model picker in its header, follow-up questions, works with
  no character open for game questions. The plan's AI column now just opens it and lists the
  steps it added. The AI advice page is now **AI settings** and left the rail.
- **Low-cost models are back in the picker:** DeepSeek Flash (the new paid default), Muse Spark
  1.3 Contributor and Claude Haiku, all under a cent a question (D36).
- **Item cards** (D39): the gear page and gear steps show items as PoB's full tooltip, in the
  rarity's colours. No item pictures yet: that needs the owner to pick a data source.

## AI models, wider plan, Gemini audit (branch `gemini-followup`)

- **Free models:** a 429 on a free model was shown as "you've used your 50 a day" even when the
  provider was busy for everyone. The message now says whose limit it was. Free models all think
  before answering and used up the reply budget, so `openrouter/free` returned nothing; they now
  get room to think and one retry. The picker shows a recommended handful plus the player's own
  choices from a checklist on the AI page, each with its last result on this device (D36).
  `node tools/ai/models.mjs` and the manual "Check which free AI models answer" workflow list
  and probe OpenRouter's free models; it needs the `OPENROUTER_API_KEY` repository secret.
- **General questions:** the AI also answers farming, crafting and buying questions, labelled as
  unchecked by PoB (D37). The ask panel has a model picker and two new quick questions.
- **Plan on desktop (≥1180 px):** two columns. The upgrade list on the left; AI advice, compare
  builds and the full difference on the right, open by default.
- **Gemini's audit** is triaged in [docs/audits/gemini-2026-12-05](audits/gemini-2026-12-05/README.md):
  what was already fixed, fixed here, won't fix, and deferred by D33.

## Before the guild release

- [ ] Try a real character import from signed-in poe.ninja and PoB desktop.
- [ ] Test an actual phone and keyboard, including the walkthrough and a long tooltip.
  Check the main flows with VoiceOver or NVDA when available.
- [ ] Test OpenRouter connect, reload, forget and a free model response from the
  owner's browser. Use the preset CI workflow for a separate synthetic check.
- [ ] Open one official trade search in the right league and verify its search scope.
- [ ] Upload a downloaded `.build` to the game and inspect the supported fields.
- [ ] Add the guild's Discord link and share the site after the checks.
- [ ] Verify headers and environment access after the deployment change.
  Scan retained GitHub Actions logs and artifacts from an authorized network.

## Five player sessions

Ask each player to paste a character, name a next upgrade, make the change and
come back with a refreshed code. Include a phone, a player who uses the
walkthrough and a player who skips it. Record time to understanding and where
they needed help. Ask what they pasted, what they did next and what they opened
instead. Keep the tally manual, without telemetry or private build data.

Afterward, prioritize observed problems. Consider more measured candidates if
players lack feasible choices, or permitted economy data if shopping repeatedly
blocks them. The PoB2 update and fixes remain the release priority.

## Patch readiness

Follow [updating PoB2](deploy.md#updating-pob2) after a new upstream stable release.
An unsupported tree should leave the previous build and profile usable. Verify a
fresh real character, the current official trade league and the live deployment.
