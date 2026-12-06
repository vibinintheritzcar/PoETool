# Release plan and handoff

The goal is a player who can paste a character, understand a useful upgrade
within one minute and return with a refreshed build. Keep the workflow focused
until five guildmates have used it. See [D33](decisions.md#d33--focus-one-job-no-new-features-until-the-guild-has-used-it).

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
for secrets and sets import limits. **PR preview links stop after this merges** until the
owner creates the `poetool-preview` Worker's token as `CLOUDFLARE_PREVIEW_API_TOKEN` in a
`preview` environment (see [the deploy runbook](deploy.md)). GitHub returned HTTP 403 for
administrative changes: the owner still needs to protect main and production, and enable
alerts and private reporting.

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
