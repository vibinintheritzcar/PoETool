# Deploying

The site is **https://poe2.ritzcar.dev**, served by the Cloudflare Worker `poetool` (free plan).
Cloudflare serves the files in `dist/` itself. [worker/index.ts](../worker/index.ts) runs only for
`/api/*`. The config is in [wrangler.jsonc](../wrangler.jsonc).

| Event | What happens | Workflow |
|---|---|---|
| Pull request | Secret scan, tests and build. Then a preview version is uploaded and its link is posted on the PR: `https://pr-<number>-poetool.<account>.workers.dev` | [ci.yml](../.github/workflows/ci.yml) |
| Merge to `main` | Tests, build, deploy to poe2.ritzcar.dev, then a smoke check of `/` and `/api/health` | [deploy.yml](../.github/workflows/deploy.yml) |

## Setup (done on 5 December 2026)
- **`CLOUDFLARE_API_TOKEN`** is a repository secret: an "Edit Cloudflare Workers" token limited
  to the `ritzcar.dev` zone. The deploy and preview jobs both use it. To replace it, make a new
  token in *Cloudflare → My Profile → API Tokens*, then run `gh secret set CLOUDFLARE_API_TOKEN`.
  Deleting the token stops all deploys and previews at once.
- **`CLOUDFLARE_ACCOUNT_ID`** is an optional repository variable, only needed if the token sees
  more than one account.
- **Previews** take `wrangler.jsonc` and the pinned CLI (`tools/deploy/package-lock.json`) from
  the base branch, so a PR can't change how it publishes. They run only for branches of this
  repository, not forks.

## Bug reports (GitHub token)
"Report a bug" in the app and the overlay posts to `/api/report`, and the Worker opens a GitHub
issue labelled `player-report` (`worker/report.ts`). Until the token is set, the form says reports
aren't switched on. To switch them on:
1. GitHub → Settings → Developer settings → **Fine-grained tokens** → Generate new token. Pick
   only the `PoETool` repository, and give it **Issues: Read and write** (nothing else).
2. In the repo folder: `node tools/deploy/node_modules/wrangler/bin/wrangler.js secret put GITHUB_TOKEN`
   and paste the token. It takes effect at once, without a deploy.
3. Optional: create the `player-report` label in the repo so reports are easy to filter (without
   it, issues are still created, unlabelled).

The token can only open and edit issues in this one repository. To stop reports, delete the
secret (`wrangler secret delete GITHUB_TOKEN`) or the token. Reports are limited to 3 a minute
from one address (`ratelimits` in `wrangler.jsonc`).

## Automatic data updates
`.github/workflows/data.yml` rebuilds the game data, the passive tree (the newest patch GGG has
tagged) and the wiki snapshot, and opens a pull request when anything changed. You merge it; it
never goes live by itself. The schedule, in UTC:

| When | Game data and tree (`pnpm data`) | Wiki snapshot (`pnpm wiki`) |
|---|---|---|
| Launch week, 2026-12-11 to 2026-12-18 | every 6 hours (00:17, 06:17, 12:17, 18:17) | once a day (06:17) |
| From 2026-12-19 | once a day (06:17) | once a day (06:17) |
| Run by hand (Actions → Data update → Run workflow) | yes | if "Also rebuild the wiki snapshot" is ticked (it is by default) |

Nothing has to be switched back after launch week: the extra 6-hourly runs still start but stop
straight away once the date is past `LAUNCH_WEEK_END` in the workflow. To change the schedule, edit
the two `cron` lines, `DAILY_CRON` and `LAUNCH_WEEK_END` at the top of the workflow. GitHub may
start scheduled runs some minutes late.

While a data pull request (branch `data/update-…`) is open, later runs update that pull request
instead of opening another, so there is only ever one to merge. On patch day, run it straight away
from Actions → Data update → Run workflow.

### One-time setup: let the workflow open pull requests
The workflow can't open its pull request until this is on (it's off by default, which is why the
job has never produced one):

1. Open https://github.com/vibinintheritzcar/PoETool/settings/actions (the repository's
   **Settings** tab → **Actions** in the left menu → **General**).
2. Scroll down to **Workflow permissions**, near the bottom of the page.
3. Tick **Allow GitHub Actions to create and approve pull requests**. Leave the read/write choice
   above it as it is: the workflow asks for the write access it needs itself.
4. Click **Save** under that section.

Then start it once by hand: **Actions** tab → **Data update** in the left list → **Run workflow**
→ **Run workflow**.

Pull requests opened by the workflow don't start the other workflows (GitHub's rule for its own
token), so there's no PR preview: the workflow tests and builds the new data itself before opening
it. Merging deploys as usual.

## Run locally
```
pnpm worker:dev
```
This builds the app and runs it with the Worker, using the pinned wrangler (install it once with
`npm ci --prefix tools/deploy`).

## Rolling back
```powershell
npx wrangler rollback --name poetool --message "Roll back"
```
Without a version ID, this returns to the version before the latest one. You can also roll back in
*Workers & Pages → poetool → Deployments*. A rollback is instant, and the next merge to `main`
deploys again. To get the old app back for good, deploy the tag `v0-archive`.
