# Deploying POETool

The site is **https://poe2.ritzcar.dev**, served as static files by Cloudflare Workers
(free plan, no Worker code). [wrangler.jsonc](../wrangler.jsonc) holds the configuration.

| Event | What happens | Workflow |
|---|---|---|
| Pull request opened or updated | Parity, typecheck and build run. After the browser sweep, a separate job uploads static assets and posts the preview link when configured: `https://pr-<number>-poetool-preview.<account>.workers.dev` | [ci.yml](../.github/workflows/ci.yml) |
| Merge (push) to `main` | Engine parity and build checks run, then the site is deployed to poe2.ritzcar.dev | [deploy.yml](../.github/workflows/deploy.yml) |
| Run by hand from the Actions tab | One preset AI question about a committed fixture, with the `OPENROUTER_API_KEY` secret; the answer is on the run's summary page, which is public | [ask-ai.yml](../.github/workflows/ask-ai.yml) |
| Something broke | Roll back (below) | — |

The build runs on GitHub Actions rather than Cloudflare's own Git builds, because it needs Docker
(Emscripten and the native LuaJIT parity check).

The [December 6 security audit](security-audit-2026-12-06.md) records credential scan
coverage and the proposed split between preview and production access.

## One-time setup

Set up the two GitHub Actions environments before merging the workflow changes.

- **Production:** the workflow deploys only from `main`. Move the production-scoped
  `CLOUDFLARE_API_TOKEN` to the `production` environment, then remove the old repository-level
  copy after a verified deploy. Keep `CLOUDFLARE_ACCOUNT_ID` as an environment variable if needed.
  In GitHub, restrict the environment to `main` and require the existing parity/build
  check through branch rules. Keep the owner’s rollback access.
- **Preview:** create a separate static Worker named `poetool-preview` with preview URLs
  enabled and no production routes. Use a separate, least-privilege token stored as
  `CLOUDFLARE_PREVIEW_API_TOKEN` in the `preview` environment. Set
  `CLOUDFLARE_PREVIEW_ACCOUNT_ID` there if needed. If Cloudflare cannot scope Worker
  edits to a single Worker, use a separate Cloudflare account for preview. Preview jobs
  skip publishing while this credential is absent. A trusted base revision supplies
  the publishing CLI through `tools/deploy/package-lock.json`, so the new preview path is usable after
  the workflow and lockfile land on main.
- Enable GitHub secret scanning, push protection, Dependabot alerts and private
  vulnerability reporting in the repository settings. The Cloud connector returned
  HTTP 403 when asked to enable those settings.
- Install the locked CLI with `npm ci --prefix tools/deploy` and run it from `tools/deploy/node_modules/.bin/wrangler`. Automated dependency updates
  propose new CLI versions and action pins for review.

The first deploy creates the `poetool` Worker and attaches `poe2.ritzcar.dev`. Cloudflare adds
the DNS record and certificate itself, and no other DNS record is touched. Previews start
working after that first deploy.

## Rolling back

From any machine signed in with `npx wrangler login`:

```powershell
npx wrangler rollback --name poetool --message "Roll back"
```

Without a version ID, this returns to the version before the latest one. You can also use the
Cloudflare dashboard: *Workers & Pages → poetool → Deployments*, then roll back to any earlier
version. A rollback is instant. The next merge to `main` deploys again.

## Security headers

[apps/web/public/_headers](../apps/web/public/_headers) sets a Content-Security-Policy. Scripts
may connect only to this site and `https://openrouter.ai`, so a player's key can't be sent
anywhere else. Adding a new outside service (prices, for example) means adding its address to
`connect-src`, or the browser will block it. PixiJS loads `pixi.js/unsafe-eval` (its eval-free mode), because the policy doesn't
allow eval.

## Local preview of the production build

```powershell
pnpm --filter @poetool/web build
npx wrangler dev
```

`wrangler dev` serves `apps/web/dist` with the same headers and fallback as production.

## Updating PoB2

The release watcher checks for a new stable PoB2 tag daily and more often around
launch. It proposes a branch pinning both the tag and its resolved commit. If
GitHub blocks automatic PR creation, use the link in the workflow's issue.

For a manual update, review the stable release, resolve the commit behind its tag,
and record both values in `pob2.version` and `pob2.commit`. Run `pnpm pob2:fetch`,
`pnpm engine:wasm`, `pnpm ref:imports`, `pnpm parity`, and the catalogue and bundle
steps in [AGENTS.md](../AGENTS.md). If a fixture uses removed game content,
regenerate it deliberately. Treat a numerical parity difference as a release
blocker. After merging and verifying deployment, test a real character and the
official trade league using [the release plan](plan.md).
