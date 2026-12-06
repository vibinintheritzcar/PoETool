# Guild release (v0.1)

Goal: guildmates can use POETool from a link before Path of Exile 2 1.0 launches
(**Friday 11 December 2026**), and tell us what's missing, wrong or needs adjusting.

- Site: https://poe2.ritzcar.dev (deploys: [deploy.md](deploy.md))
- Repo: https://github.com/vibinintheritzcar/PoETool (public)
- Release target: Wednesday 9 or Thursday 10 December.

## What ships

| Ships | Status |
|---|---|
| Open a character from a PoB code, real stats in plain language, problems to fix | Done |
| Compare with a target build: side-by-side numbers, resistance gaps | Done |
| Real differences from the target: gems (main skill first), passives (shown on the tree), gear (base, rarity, added or removed mods, different rolls) | Done |
| Gear and skills pages for pasted builds | Done |
| Passive tree search with keyboard selection, modifier text, and canvas centering | Done |
| Ranked next steps for a real character, no AI key: PoB measures every fitting support, nearby passive, target item and resistance fix, and the best come first, for the goal the player picks (D23) | Done |
| Optional practice character and target in Settings, ranked by the engine in a separate tab | Ready for review |
| Send feedback page: three GitHub forms, optional Discord link | Done (Discord link to add) |
| AI advice: the model explains which ranked steps to do first for the player's question; new suggestions are opt-in and measured by PoB2 (D30). OpenRouter, free or paid models, player's own key | Done (needs a real-key test) |
| Character check-up: missing attributes, over-reserved spirit or mana, skill costs, slowed movement, gems far below their level (D24) | Done |
| Try them together: apply chosen steps at once, one measurement, copy the changed build as a PoB code; "Better together" pairs (D26, D31) | Done |
| Find on trade: gear steps open the official trade site searching the base type, in a league the player types (D27) | Done (needs one check by a person) |
| Follow it in the game: download a `.build` file for the in-game Build Planner, without passives (D28) | Done (needs one check in the game) |
| Guide stages: pick a guide's levelling or endgame tree (D29) | Done |
| Hosted at poe2.ritzcar.dev (Cloudflare), deployed on every merge to `main` after the engine parity check; previews on pull requests | Done (live since 5 Dec) |

Not in this release: account import (GGG approval), build browsing and indexing other builds
(needs poe.ninja's permission), prices.

## Before release (checklist)

- [x] Push to `main`.
- [x] Cloudflare API token saved as the repository secret `CLOUDFLARE_API_TOKEN` ([deploy.md](deploy.md#one-time-setup)). Done 5 Dec.
- [x] Merge the open pull requests (#1 AI advice + deploy, #2 direction docs). Done 5 Dec.
- [x] First "Deploy site" run is green. Checked on the live site on 5 Dec: security headers present,
      the engine boots, a test build (corpus build 09) shows the same numbers as native PoB2, the
      passive tree draws, and the AI advice page lists OpenRouter's models.
- [x] PR previews: the link is posted on the PR and opens the site (checked on #2).
- [x] Create the labels `wrong number`, `missing`, `adjust` so the forms tag reports. Done 5 Dec.
- [ ] Paste a real character (one of ours, not a test build) on the live site.
- [ ] AI advice with a real key: connect a free OpenRouter account, ask on the plan, check the steps
      and that "Connect with OpenRouter" returns to the site. The owner does this with their own account.
      Away from a computer, the owner can add a capped key as the `OPENROUTER_API_KEY` Actions secret and
      run "Ask the AI about a build" from the Actions tab: it tests the model's answer, not the site's connect flow.
- [x] "Get your PoB code" guide on the start page, replacing the account sign-in (#4).
- [x] Passive tree node icons and frames from PoB2's tree art, with PoB's orbit arcs.
- [x] PoB-style hover details for passives, items and gems: PoB's own tooltips, stat differences included.
- [ ] Trade link: on a gear step, click "Find on trade" once and check the search opens filled in
      (the trade site's bot check stops automated checks).
- [ ] Build Planner file: on the Target page, download the `.build`, put it in
      `Documents/My Games/Path of Exile 2/BuildPlanner`, and check the game lists it.
- [ ] Set `DISCORD_URL` in `apps/web/src/app/links.ts` to the guild's invite or channel link.
- [ ] Post the link in the guild Discord: the draft is under [Release post](#release-post-draft).

### Review with five guildmates

Ask each person to open a character, explain their first recommended action, try it,
then return with a refreshed code. Record whether they reached an understood action
within 60 seconds and where they needed help. Include one phone, a player using the
walkthrough and another who skips it. Ask what they pasted, what they did next and
what they opened instead. Keep the signed-in poe.ninja, trade, OpenRouter and in-game
checks on the release checklist above.

### Known issues

- Cloudflare adds its Web Analytics script (`static.cloudflareinsights.com/beacon.min.js`) to pages
  for browsers. The Content-Security-Policy blocks it, so nothing is sent, but it logs a console
  error on every page. The owner chose to leave it (D21): it's harmless and sends nothing. Turning
  Web Analytics off for `poe2.ritzcar.dev` in the Cloudflare dashboard would remove the error.

## Release post (draft)

For the guild Discord (about 1,700 characters; Discord's limit is 2,000). Built from the README's
"What's real" table, with the 1.0 caveat. Mention the Discord feedback channel once
`DISCORD_URL` is set, and update the "What's real" lines if the README's table changes.

```text
**POETool: a friendlier build planner for PoE 2** → https://poe2.ritzcar.dev

Paste your character, pick the build you're aiming for, and it tells you what's different and what to change first, in plain words. Every number comes from Path of Building's own engine running in your browser, so it matches PoB exactly.

**How to use it**
1. **Your character:** on the start page, open "Get your Path of Building code". The quickest way is poe.ninja (log in, pick your character, Copy PoB code), no install needed. Paste it anywhere on the site.
2. **Your target:** paste the PoB code from your build guide.
3. **The plan:** your next steps, best first: support gems, passives, your target's items and resistance fixes, each measured on your character. Then everything your target has that you don't. Point at (or tap) any passive, item or gem for PoB's full details.

**What's real right now**
• Every stat, from PoB's engine
• Resistance gaps and other problems
• Your next steps, ranked by how much each helps, no AI needed
• Gem, passive and gear differences from your target
• Optional AI advice with your own free OpenRouter account; PoB measures every suggestion before it becomes a step

**Not yet:** measuring several changes together, account import, browsing popular builds, trade searches.

**1.0 heads-up:** until Path of Building releases its 1.0 update, builds with new 1.0 content (the Duelist, new items and passives) may not open, or open with a note saying which parts the numbers leave out. The site updates the same day PoB does.

Free, no ads, no account. Your builds stay in your browser. A fan project, not affiliated with or endorsed by Grinding Gear Games.

**Tell me what's wrong, missing or confusing:** use **Send feedback** on any page (it takes you to a short GitHub form), or reply here.
```

## Launch day: PoE 2 1.0

The engine and game data are pinned to one PoB2 release (`pob2.version`). Until PoB2 ships a
release for 1.0, new 1.0 content (the Duelist, new items and passives) is unknown to it. Players
see one of two messages: a build on a newer passive tree doesn't open and says why; a build with
new items, gems or passives on a known tree opens with a note naming them, because PoB leaves
them out of the numbers (D22). Tell the guild this in the release post.

When PoB2 publishes its 1.0 release, update right away (below), usually the same day. Also set
the 1.0 league's name as the trade links' default in `apps/web/src/data/trade.ts` (`DEFAULT_LEAGUE`;
players can type another one).

## Updating to a new PoB2 release

The **Check for a PoB2 release** workflow runs daily, hourly on 11–13 December, and manually
from Actions. When PoB2 has a newer stable release it proposes the update itself
(`tools/pipeline/propose-pob2-update.mjs`):

- it pushes a branch `pob2-<tag>` that updates `pob2.version` and `pob2.commit`, and starts CI on it
  (engine rebuild, parity against native PoB2, site build);
- it opens a pull request. This repository doesn't let workflows open pull requests (Settings →
  Actions → General → "Allow GitHub Actions to create and approve pull requests" is off), so it
  opens an **issue** instead, with a link that opens the pull request in one click.
- The owner merges when parity passes. Nothing merges or deploys by itself, and an existing
  `pob2-<tag>` branch is never proposed twice.

If CI fails on the branch, follow the manual steps below on that branch. Remove the hourly
schedule line after launch week.

Manual update:

1. Find the tag on https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases
   (PoE 2 releases are `v0.x.y`, or `v1.x.y` from 1.0; `v2.x` tags are PoE 1 and are refused).
2. Put the tag in `pob2.version` and its resolved commit in `pob2.commit`, then locally:

   ```powershell
   pnpm pob2:fetch
   pnpm engine:wasm
   pnpm parity
   ```

3. If `pnpm parity` fails because a golden build no longer loads (removed items or passives),
   regenerate the synthetic corpus with `pnpm corpus:generate`, then run `pnpm parity` again.
   If it fails on a *difference* between WebAssembly and native, don't ship: that's a runtime bug.
4. Commit `pob2.version` (and any regenerated corpus) and push. The deploy workflow rebuilds
   the engine, re-runs parity and publishes. The start page shows the new PoB version.

## Verify the no-install import at 1.0

With a real Path of Exile account, follow the start page's poe.ninja instructions and confirm
the account page, refresh controls, and **Copy PoB code** button. Paste the code on a POETool
page, refresh the character on poe.ninja, then copy and paste it again to check the update.
POETool links to poe.ninja and reads the pasted code locally. It makes no requests to poe.ninja.

In **Build profiles**, save a character and its target, open another build, then reopen the saved
profile. After pasting a refreshed code, choose **Update from current** and verify the profile
still opens the refreshed build after reloading.

## Feedback triage

Reports arrive as GitHub issues from three forms (wrong number, missing, adjust) or in Discord.
Wrong numbers come first: compare against Path of Building desktop with the pasted code. If
desktop PoB shows the same number, it's PoB's calculation, not ours.
