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
