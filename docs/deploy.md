# Deploying POETool

The site is **https://poe2.ritzcar.dev**, served as static files by Cloudflare Workers
(free plan, no Worker code). [wrangler.jsonc](../wrangler.jsonc) holds the configuration.

| Event | What happens | Workflow |
|---|---|---|
| Pull request opened or updated | Parity, typecheck and build run. Then a preview is uploaded, and its link is posted on the PR, and the browser sweep runs (every golden build on every page, about 6 minutes): `https://pr-<number>-poetool.<account>.workers.dev` | [ci.yml](../.github/workflows/ci.yml) |
| Merge (push) to `main` | The same checks run, then the site is deployed to poe2.ritzcar.dev | [deploy.yml](../.github/workflows/deploy.yml) |
| Run by hand from the Actions tab | One AI question about a build, with the `OPENROUTER_API_KEY` secret; the answer is on the run's summary page, which is public | [ask-ai.yml](../.github/workflows/ask-ai.yml) |
| Something broke | Roll back (below) | — |

The build runs on GitHub Actions rather than Cloudflare's own Git builds, because it needs Docker
(Emscripten and the native LuaJIT parity check).

The [December 6 security audit](security-audit-2026-12-06.md) records credential scan
coverage and the proposed split between preview and production access.

## One-time setup

*Done on 5 December 2026: the token "POETool GitHub deploy" is saved as the secret. These steps are
for replacing it.*

1. **Cloudflare API token.**
   - In the Cloudflare dashboard, go to **My Profile → API Tokens → Create token** and pick the
     **Edit Cloudflare Workers** policy template.
   - Edit the **Zone policy** to Include → Specific zone → `ritzcar.dev`, and the **Account policy**
     to your account. No expiration and no IP filter, because GitHub's runners don't have fixed addresses.
   - **Continue to summary → Create Token**, then copy it. Cloudflare shows it only once. If the
     Copy button doesn't work (some embedded browsers block the clipboard), select the token and
     press Ctrl+C, or use **Roll** on the token later to get a new value.
   - The token can edit every Worker in the account, because that's how the template's Workers
     permission works, but only `ritzcar.dev` for routes. Delete it in the dashboard to stop deploys.
2. **Store it in GitHub** as the repository secret `CLOUDFLARE_API_TOKEN`. Either use
   *Settings → Secrets and variables → Actions → New repository secret*, or run this in a terminal
   and paste the token at the hidden prompt:

   ```powershell
   gh secret set CLOUDFLARE_API_TOKEN --repo vibinintheritzcar/PoETool
   ```

3. **Optional:** add the repository *variable* (not a secret) `CLOUDFLARE_ACCOUNT_ID`. It's only
   needed if the token can see more than one account.
4. **Preview links** live on your account's `workers.dev` subdomain. If you've never opened
   *Workers & Pages* in the dashboard, open it once and pick a subdomain.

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
