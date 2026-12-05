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
| Real differences from the target: gems (main skill first), passives (shown on the tree), gear (mods to look for) | Done |
| Gear and skills pages for pasted builds | Done |
| Example character with a numbered, previewable plan | Done (labelled "Example data") |
| Send feedback page: three GitHub forms, optional Discord link | Done (Discord link to add) |
| AI advice: ask a question on the plan; suggestions are measured by PoB2 and become steps. OpenRouter, free or paid models, player's own key | Done (needs a real-key test) |
| Hosted at poe2.ritzcar.dev (Cloudflare), deployed on every merge to `main` after the engine parity check; previews on pull requests | Needs the Cloudflare token (below) |

Not in this release: ranking every change by impact (upgrade engine), account import (GGG approval),
build browsing and indexing other builds (needs poe.ninja's permission), trade searches.

## Before release (checklist)

- [x] Push to `main`.
- [ ] Cloudflare API token saved as the repository secret `CLOUDFLARE_API_TOKEN` ([deploy.md](deploy.md#one-time-setup)).
- [ ] Merge the open pull requests; the merge to `main` deploys poe2.ritzcar.dev.
- [ ] AI advice with a real key: connect a free OpenRouter account, ask on the plan, check the steps
      and that "Connect with OpenRouter" returns to the site.
- [ ] First "Deploy site" run is green; open the site and paste a real character.
- [ ] Set `DISCORD_URL` in `apps/web/src/app/links.ts` to the guild's invite or channel link.
- [ ] Optional: create the labels `wrong number`, `missing`, `adjust` so the forms tag reports.
- [ ] Post the link in the guild Discord with the "What's real" table from the README.

## Launch day: PoE 2 1.0

The engine and game data are pinned to one PoB2 release (`pob2.version`). Until PoB2 ships a
release for 1.0, new 1.0 content (the Duelist, new items and passives) is unknown to it: such
builds may fail to open or show wrong numbers. Tell the guild this in the release post.

When PoB2 publishes its 1.0 release, update right away (below), usually the same day.

## Updating to a new PoB2 release

The **Check for a PoB2 release** workflow runs daily and can be run manually from
Actions. A higher stable upstream version appears in its summary and annotations.
The workflow leaves the pin, build fixtures and deployment under owner review.

1. Find the tag on https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases
   (PoE 2 releases are `v0.x.y`, or `v1.x.y` from 1.0; `v2.x` tags are PoE 1 and are refused).
2. Put the tag in `pob2.version`, then locally:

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
