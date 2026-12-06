# POETool security audit · December 6, 2026

Audited product revision `4b4c87f` and the GitHub repository's available history. This
report contains no credentials, raw scanner output, private builds or signed download
links. It records the read-only audit and the recommended hardening sequence.

## Conclusion

No credentials were detected in the available GitHub commits, public discussion text
or generated production assets. The current ordinary-use browser path keeps an
OpenRouter key in tab-scoped storage and sends it in the authorization header to the
provider. The evidence covers accessible material and controlled browser testing.
GitHub log and artifact downloads and administrative secret-scanning alerts could
not be inspected here.

The highest-priority improvements are at the deployment boundary. Preview and
production deployments currently use the same configured Cloudflare secret, and the
public GitHub API showed no enforced rules for `main`. Separate the preview and
production publishing paths and add a protected merge and deploy path.

## Where credentials were checked

| Scope | Result and coverage |
| --- | --- |
| Public GitHub commits | Gitleaks 8.30.1 with built-in rules and an explicit OpenRouter-format rule reported zero findings across 91 unique commits. A fresh mirror included 33 branches, 32 PR head refs and one PR merge ref. No tags were advertised. The scan included merge diffs and nested decoding. A separate positive control verified detection of a synthetic OpenRouter-format value. |
| Local Git history | The checkout's refs and available reflogs covered 90 commits. The same redacted scan reported zero findings. This supplementary scan can cover workspace-only history. |
| GitHub discussion | Scanned 32 issue/PR bodies and 33 discussion comments fetched through GitHub. PR review bodies, line comments, commit comments and releases returned zero entries. The scanner reported zero findings. |
| Production build output | The local production build's exposed assets, including generated web/engine files, were scanned with nested decoding and shallow archive inspection. No matches. The Vite build configuration exposes version and base-path values and has no client definition that injects a repository API key. |
| GitHub Actions | Reviewed committed workflow and script code, permissions available through the API, run metadata, and artifact inventory. The manual OpenRouter workflow returned zero runs in the accessible list. GitHub listed 40 retained artifacts, all named `parity-report`. Attempts to retrieve a deploy log and a representative artifact were blocked by the Cloud network. Log contents, job summaries, deleted or expired artifacts and secret values were outside this audit. |
| Dependencies and workflow syntax | `pnpm audit --json` returned zero advisories in all severity bands for the installed npm graph. Actionlint 1.7.12 passed its workflow checks. These checks do not cover every native component, upstream image or runtime download. |

The mirror and GitHub APIs expose currently reachable refs and retained public records.
Deleted remote objects, private forks, private reports, provider logs, deposits in
browser/password-manager storage, and GitHub settings hidden from the connector are
outside the claim. No live credential was supplied, validated or printed. GitHub's
secret-scanning alert API was unavailable to the connector. The Dependabot endpoint
reported that alerts are disabled.

## Browser application review

- **Manual key.** The entry field masks the value and disables autocomplete and
  spellcheck. Successful save clears the input. The key is kept in `sessionStorage`
  and in the app's in-memory state. Model preferences are written to `localStorage`
  separately. Reload and **Forget this key** work as expected. Tab storage is
  readable by the app's own same-origin JavaScript, so the strength of this design
  depends on keeping that origin and its dependencies trustworthy. Browser tab-restore
  policies can affect session lifetime. The audit checked an independently opened tab.
- **OAuth and network.** The implementation requires a secure context, creates
  a random PKCE verifier and state, checks state before exchange and rejects redirects
  on authenticated provider requests. It removes the verifier from session storage
  and clears the callback from the final route. Chromium with a mocked provider
  verified that an explicit **Ask** made one authenticated OpenRouter request and
  kept the fixture key out of the body, browser-local storage and final URL. The
  authorization code and state first enter the callback
  URL as query parameters, before JavaScript can clean the route. They are distinct
  from the API key and the code is PKCE-bound. Hosting logs and real provider behavior
  remain unverified.
- **Content and storage.** Pasted builds are parsed in a dedicated Web Worker.
  The reviewed view renders imported data and model text with React text nodes.
  Feedback links prefill page/version, and pasting the build into the public report
  is a user action. Advice and builds persist locally, while the prompt is sent to
  OpenRouter on explicit use. The public CLI workflow has a different boundary and
  must never be used to submit a private character or personal question.
- **Headers and hosting.** The Cloudflare static config sets a CSP restricting script,
  worker and network origins, disables embedding and plugins, and includes
  `nosniff`, a referrer policy and a permissions policy. The live headers could not
  be independently fetched from this Cloud environment. The historical Cloudflare
  analytics injection is expected to be blocked under D21.

## Findings and recommended remediation

| Priority | Finding | Resolution and verification |
| --- | --- | --- |
| High | **Deployment credential isolation.** Same-repository preview jobs and production deploys use the same configured Cloudflare secret. Preview CI runs branch code and dependencies in the job that later publishes. Fork previews are excluded. The setup guide describes a token that can edit Workers across the account. The deployed token's actual permissions could not be inspected. | Use a separate, least-privilege preview credential and a separate preview Worker or equivalent deployment boundary. Put production credentials in the gated production environment. Keep untrusted builds free of deployment credentials and keep the trusted deploy execution small. Scope PR comment write access to the publishing step's job. Check that preview permissions cannot manage production, unrelated Workers or DNS. Keep privileged jobs from checking out untrusted code. |
| High | **Main and production gates.** The public branch API reported `protected: false`, the branch rule listing was empty, and the production environment listed no protection rules or branch policy. A push to main can deploy after the job's checks. | Have the owner require pull requests, the parity/build checks and appropriate review on main, block force pushes, and restrict the production environment to the protected branch and trusted workflow. Keep a documented emergency rollback path. |
| Medium | **Continuous monitoring.** Dependabot alerts were reported disabled. The workflow review found no repository secret-scan gate. A periodic audit covers fewer events than an enforced control. | Enable GitHub secret scanning and push protection where available, inspect existing alerts, and add redacted secret scanning to CI. Enable Dependabot or an equivalent advisory monitor. Verify alert delivery and remediation ownership. |
| Medium | **Mutable tooling that participates in publishing.** Actions use major version tags, Cloudflare publishing resolves `wrangler@4` at runtime, and the reference Docker image uses `latest`. PoB2 is selected by tag; native Lua and luautf8 archives already have SHA-256 checks. | First pin the publishing CLI to a reviewed version in the lockfile, pin privileged actions to commit SHAs and avoid unnecessary persisted checkout credentials. Then pin container digests and record the resolved PoB2 commit against the approved release. Use automated reviewed updates to keep those pins current. |
| Medium | **Public AI test inputs and output.** The manual workflow accepts a raw build or free-form question as a public input and writes the model's response into logs and a public job summary. Raw remote error messages can also flow into the app or CLI error display. No workflow runs were visible in the accessible listing. | Restrict public CI to committed synthetic fixtures and preset questions, or run personal tests privately. Use a dedicated capped key, sanitize provider error text, and keep credential-shaped values out of logs and summaries. Ensure the regular signed-in browser QA remains a separate test. |
| Medium | **Untrusted import limits.** The input path decodes and inflates build codes, then parses XML. The reviewed import path has no explicit application-level input/output limits or worker timeout. The Web Worker protects UI scheduling but still uses device memory. | Bound compressed input, decoded output and parser work in the import path. Add a per-operation timeout or cancellation that recovers the worker and keeps the active build. Test normal large builds, malformed input and timeout recovery without pushing test traffic to production. |
| Low | **Accidental commits of local credential files.** The repo ignores Wrangler state and generated assets but does not ignore `.env.local` by default. No matching credential file or leaked value was detected in the history. | Ignore local env files and private key formats with an explicit exception for a documented placeholder-only example. Add a local and CI scan to catch accidental commits independently of naming. |
| Low | **Key retirement and historical browser storage.** Early code allowed opt-in persistent key storage in the user's own `localStorage`. The current app dropped a synthetic legacy key on reload without migrating it into session storage. **Forget this key** removes local access and does not revoke it at OpenRouter. Old origins or earlier deployed previews were outside our visibility. | Spell out that forgetting is local, keep the provider revocation link near the control, and tell early testers who used the old remember option on a preview to verify or revoke that preview's key if it is no longer needed. |
| Low | **Private reporting.** The repository links to public feedback forms. No `SECURITY.md` was found in the audited checkout. | Document a private way to report security issues, enable GitHub private vulnerability reporting if appropriate, and direct reporters away from public forms for sensitive evidence. |

## Handoff and verification gates

1. Ask the repo and Cloudflare owner to verify deployment scopes, protect main,
   enable alerts and separate publishing credentials. Review actual dashboard settings
   without copying or requesting secret values.
2. Ship a first hardening PR for the repository ignore rules, redacted scanning and
   trusted CI boundaries. Follow with fixture-only AI checks and bounded imports.
   Include the browser key tests and the existing PoB parity checks where applicable.
3. From an authorized network, verify deployed headers on the main site and previews,
   run OpenRouter OAuth/reload/forget with a capped test key controlled by its owner,
   and scan retained logs and artifacts in a private workspace. Ask GitHub's own
   secret-scanning UI to check broader retained history.
4. If a real credential is ever identified, privately identify its provider and scope,
   revoke or rotate it first, review provider usage, and then remove it from reachable
   artifacts and history. A clean code commit does not revoke an already exposed key.

Source paths for repeat work include `apps/web/src/ai/openrouter.ts`,
`apps/web/src/pages/AiPage.tsx`, `apps/web/public/_headers`, `wrangler.jsonc`,
`.github/workflows/ci.yml`, `.github/workflows/deploy.yml`,
`.github/workflows/ask-ai.yml`, `tools/ai/ask.mjs`,
`packages/engine/lua/host.lua`, and `packages/engine/native/lpobhost.c`.
