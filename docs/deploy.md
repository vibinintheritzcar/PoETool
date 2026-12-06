# Deploying POETool

The site is **https://poe2.ritzcar.dev**, served as static files by Cloudflare Workers
(free plan). The only Worker code is the no-account feedback form,
[worker/index.js](../worker/index.js), which runs for `/api/*` alone (D42).
[wrangler.jsonc](../wrangler.jsonc) holds the configuration.

| Event | What happens | Workflow |
|---|---|---|
| Pull request opened or updated | Parity, typecheck and build run. After the browser sweep, a separate job uploads static assets and posts the preview link: `https://pr-<number>-poetool.<account>.workers.dev`. A preview is an unpublished version of the `poetool` Worker; only a merge to `main` puts a version live | [ci.yml](../.github/workflows/ci.yml) |
| Merge (push) to `main` | Engine parity and build checks run, then the site is deployed to poe2.ritzcar.dev. A smoke test then checks the live site (`tools/browser/smoke.mjs`); if it fails, roll back | [deploy.yml](../.github/workflows/deploy.yml) |
| Run by hand from the Actions tab | One preset AI question about a committed fixture, with the `OPENROUTER_API_KEY` secret; the answer is on the run's summary page, which is public | [ask-ai.yml](../.github/workflows/ask-ai.yml) |
| Something broke | Roll back (below) | — |

The build runs on GitHub Actions rather than Cloudflare's own Git builds, because it needs Docker
(Emscripten and the native LuaJIT parity check).

The [December 6 security audit](security-audit-2026-12-06.md) records credential scan
coverage and the proposed split between preview and production access.

## One-time setup

One Worker, one token (D35). *Done on 5 December 2026: the token "POETool GitHub deploy" is the
repository secret `CLOUDFLARE_API_TOKEN`.*

- **The token** is a Cloudflare API token from the **Edit Cloudflare Workers** template, with the
  zone limited to `ritzcar.dev`. It stays a **repository** secret (not an environment secret),
  because both the deploy job and the PR preview job use it. To replace it, create a new one in
  *Cloudflare → My Profile → API Tokens*, then run `gh secret set CLOUDFLARE_API_TOKEN` and paste it.
  Delete it in Cloudflare to stop all deploys and previews at once.
- **Previews** are versions of `poetool` uploaded with `wrangler versions upload --preview-alias`.
  They get a `workers.dev` link and never touch poe2.ritzcar.dev. They run only for branches of
  this repository, not forks. The job takes `wrangler.jsonc` and the locked CLI
  (`tools/deploy/package-lock.json`) from the base branch, so a PR can't change how it publishes.
- **Optional:** the repository variable `CLOUDFLARE_ACCOUNT_ID`, only if the token sees more than
  one account. The previews' `workers.dev` subdomain is set once in *Workers & Pages*.
- Enable GitHub secret scanning, push protection, Dependabot alerts and private
  vulnerability reporting in the repository settings. The Cloud connector returned
  HTTP 403 when asked to enable those settings.
- Install the locked CLI with `npm ci --prefix tools/deploy` and run it from `tools/deploy/node_modules/.bin/wrangler`. Automated dependency updates
  propose new CLI versions and action pins for review.

### The feedback form's GitHub token

The form on the feedback page files each report as a public issue, using a GitHub token that
only the Worker holds. Until the token is set, the form says it isn't working and points players
at the GitHub links. To set it up (about five minutes, after the guild-test PR is deployed):

1. On GitHub: *Settings → Developer settings → Personal access tokens → Fine-grained tokens →
   Generate new token*. Name it "POETool feedback form", give it an expiry (90 days is fine),
   choose *Only select repositories → PoETool*, and under *Repository permissions* set
   **Issues: Read and write**. Leave everything else at *No access*. Generate and copy it.
2. In Cloudflare: *Workers & Pages → poetool → Settings → Variables and Secrets → Add*, type
   **Secret**, name `GITHUB_TOKEN`, paste the token, and deploy. (Or, signed in with wrangler:
   `tools/deploy/node_modules/.bin/wrangler secret put GITHUB_TOKEN` and paste it there.)
3. Send a test report from https://poe2.ritzcar.dev/#/feedback, check it appears in Issues, and
   close it.

The token can only create and edit issues on this one repository. If it leaks, delete it on
GitHub and make another. When it expires, the form falls back to the GitHub links until it's
replaced. The Worker stores nothing: no IP addresses, no cookies. It limits each address to five
reports a minute, ignores bots that fill a hidden field, accepts posts only from the site's own
pages, and breaks `@mentions` so a report can't notify anyone. For local testing, put
`GITHUB_TOKEN=...` in a `.dev.vars` file (gitignored) and run `wrangler dev`.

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

The page (`/` and `/index.html`) is sent with `Cache-Control: ... no-transform`, so Cloudflare's edge
doesn't rewrite it. Without it, Cloudflare injected its Web Analytics beacon
(`static.cloudflareinsights.com/beacon.min.js`) into the HTML. The dashboard has no Web Analytics
site to turn off, and the zone's RUM setting is off. The CSP blocked the beacon, but the browser's
CSP error failed the smoke test on every deploy from #47 to #51. If the smoke test reports
`cloudflareinsights` again, check this header first.

## Local preview of the production build

```powershell
pnpm --filter @poetool/web build
npx wrangler dev
```

`wrangler dev` serves `apps/web/dist` with the same headers and fallback as production.

## Updating PoB2

The release watcher checks for a new stable PoB2 tag daily and more often around
launch. It proposes a branch pinning both the tag and its resolved commit, with the
new release's item pictures from RePoE in the same commit. If GitHub blocks automatic
PR creation, use the link in the workflow's issue.

The item picture check (`.github/workflows/item-art-update.yml`) runs daily, and hourly
on 11–13 December. When RePoE has new or changed pictures for the items the pinned PoB2
knows, it force-pushes them to the `item-art-update` branch and opens or updates one pull
request. Only `apps/web/public/item-art/` changes; check an item card on the preview and
merge. Neither workflow merges or deploys anything itself.

For a manual update, review the stable release, resolve the commit behind its tag,
and record both values in `pob2.version` and `pob2.commit`. Run `pnpm pob2:fetch`,
`pnpm engine:wasm`, `pnpm ref:imports`, `pnpm parity`, and the catalogue and bundle
steps in [AGENTS.md](../AGENTS.md). If a fixture uses removed game content,
regenerate it deliberately. Run `pnpm catalog:items` to update the item pictures from RePoE
and commit what changed in `apps/web/public/item-art/` (D41). Treat a numerical parity difference as a release
blocker. After merging and verifying deployment, test a real character and the
official trade league using [the release plan](plan.md).
