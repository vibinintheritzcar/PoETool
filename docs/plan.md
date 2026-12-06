# Release plan and handoff

The goal is a player who can paste a character, understand a useful upgrade
within one minute and return with a refreshed build. Keep the workflow focused
until five guildmates have used it. See [D33](decisions.md#d33--focus-one-job-no-new-features-until-the-guild-has-used-it).

## Current review

[PR #34](https://github.com/vibinintheritzcar/PoETool/pull/34) covers an empty
first visit, optional walkthrough and Settings replay, simpler plan, safe target
replacement, calculation context, profile backup, refresh comparisons and
credential hardening. Keep the practice example in a separate tab. The active
character must survive an invalid or unsupported paste.

The branch also separates CI builds from publishing, pins dependencies, scans
for secrets and sets import limits. GitHub returned HTTP 403 for administrative
changes. The owner still needs to configure separate Cloudflare credentials,
protect main and production, and enable alerts and private reporting.
Follow [the deploy runbook](deploy.md).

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
