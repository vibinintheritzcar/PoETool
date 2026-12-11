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

## Weekly data updates
`.github/workflows/data.yml` rebuilds the game data, the passive tree (the newest patch GGG has
tagged) and the wiki snapshot every Monday, and opens a pull request when anything changed. To let
it open pull requests, once: Settings → Actions → General → Workflow permissions → tick "Allow
GitHub Actions to create and approve pull requests". On patch day, run it straight away from
Actions → Data update → Run workflow.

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
