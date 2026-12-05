# Vision review

*2026-12-05 · reviewed against PoB2 v0.23.1 and commit 1bb12e7, plus the uncommitted AI advice work*

> **Status: approved on 2026-12-05 and archived.** The owner's answers are at the end (§11). The decisions
> are recorded in [decisions.md](decisions.md), and [MILESTONES.md](../MILESTONES.md),
> [PRODUCT.md](../apps/web/PRODUCT.md) and [PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md) are updated. This file
> keeps the reasoning, gap analysis and sources as they were, and isn't maintained. Where it differs from
> decisions.md, decisions.md wins. One example: decisions went into a single log rather than one file each.

This review compares the "PoE2 copilot" vision (automatic, assisted and manual modes; diagnostics;
sandbox; optimisation; BYOK AI; live data; loot filters; hosting on ritzcar.dev) with what POETool
is today. It ends with a recommended MVP, a phased roadmap, the ritzcar.dev deployment and the
questions to settle first.

---

## 1. What we have today

| Area | State |
|---|---|
| **Engine** | Path of Building PoE2's own Lua runs in the browser as WebAssembly, in a Web Worker. Parity: **27 of 27** golden builds match native PoB2 to the bit (about 28,000 values). A build loads and fully recalculates in about 0.4 s. The download is 4.7 MB (gzip) plus a 415 KB runtime. |
| **Engine API** (`host.lua`) | `load_code`, `summary`, `details`, `export_code`, `advice_context` (reachable notables and keystones, compatible unused supports) and `whatif` (add a support, allocate a passive with its path, swap in a rare item). None of these change the build. |
| **"What if" speed** (measured today, Node) | **12–23 ms per candidate.** Measuring all 45 reachable notables plus 40 supports took **1.0–1.9 s** per build (6 corpus builds). The browser is assumed to be similar; still to confirm there. |
| **App** | React 19, Vite, TypeScript, PixiJS. The journey: open your character (PoB code) → pick a target build → see the plan. Pages: character, target, plan, passive tree, gear, skills, AI advice, feedback, plus an engine lab for development. |
| **Diagnostics** | A "problems" list (resistances below the cap and similar rules), plus real differences from the target: gems (main skill first), passives (shown on the tree), and gear mods to look for. |
| **Plan** | For a real character, the plan holds AI-suggested steps, each measured by PoB. The numbered and ranked example plan uses **made-up data**, labelled "Example data". |
| **AI advice** (uncommitted) | Bring your own OpenRouter key: free models by default, paid ones optional. "Connect with OpenRouter" makes a key with a spending cap, using PKCE (the browser-only sign-in flow). One request per question: the build's facts and PoB's options go to the model, which returns JSON in a fixed shape. **Every suggestion is measured with `whatif` before it becomes a step**; suggestions PoB can't apply are listed with its reason. The key stays in the browser and goes only to openrouter.ai. |
| **Storage** | localStorage: one character, one target, one advice result. There's no build library yet. |
| **Hosting** | A GitHub Actions workflow builds the engine, runs the parity check and publishes to GitHub Pages. **Pages isn't switched on yet**, so the site isn't live. CI runs the same checks on branches and pull requests. |
| **Docs** | MILESTONES.md (M0–M15), PRODUCT.md, DESIGN.md and design.json, the M0 report, the guild release checklist, outreach drafts for GGG OAuth and poe.ninja (not sent), NOTICE.md. |
| **Not built** | Ranking of every possible change (the "upgrade engine"), sandbox, levelling stages, build library, account import, build browsing, prices and trade, loot filters, the editors (tree, gems, items, config), the custom domain. |

## 2. How it lines up with the vision

**Strong fit, keep as is**

- **Deterministic first, AI second.** The vision's rule that "AI orchestrates deterministic tools" is how AI advice already works:
  - the model may only choose from options PoB lists;
  - PoB measures each suggestion before the player sees it.
- **Core features need no AI key.** Opening a character, comparing with a target and reading the problems all work without AI.
- **Browser first, no installs, no server holding user data.** Keys and builds stay on the player's device.
- **Free models.** These are the default; a free OpenRouter account is enough.
- **Plain language and progressive disclosure.** These are product principles already, carried into DESIGN.md.

**Partial fit, needs work**

- **Progression.** We have the current build and one target. Alternatives, a sandbox and levelling stages are missing.
- **Diagnostics.** We have rules for confirmed problems, but they don't separate confirmed, likely and potential problems.
- **Optimisation.** We only have AI suggestions checked one by one. There's no deterministic search and no objectives or constraints.
- **Modes.** Manual (paste) and assisted (AI) exist. Automatic mode is blocked (next list).

**Conflicts with the outside world (verified, see §8)**

- **Automatic character sync.** GGG's developer docs say they are *currently unable to process new OAuth applications*. Without an OAuth client, characters can't be read from a player's account. M4 (account import) is blocked.
- **Indexing other players' builds.** poe.ninja's build and character endpoints are internal and not available to third parties. Only its economy (price) API is public.
- **In-app trade search.** The trade site's search endpoints aren't in GGG's documented API, and the docs forbid reverse-engineering undocumented endpoints. Linking out to the trade site is the safe path.
- **Rust rewrite.** The vision itself asks for benchmarks first. Today's numbers don't justify a rewrite (§1, §4 D1).

**New opportunity the vision didn't list**

- **The in-game Build Planner.** Since 0.5, PoE 2 loads `.build` files: GGG publishes the JSON format (version 1, marked experimental) and describes it as being for builds from third-party sources.
  - A file can hold the passives, skills, supports and gear hints, each with a level range and a note.
  - POETool could export the player's plan as a `.build`, so the plan follows them into the game.
  - We would never touch the game's files: the player downloads the file and uploads it on pathofexile2.com, or saves it to their BuildPlanner folder.

## 3. Gap analysis

Phase codes refer to the roadmap in §7:

- **P0**: guild release.
- **P1**: launch week.
- **P2**: v0.2, "next best step".
- **P3**: v0.3, progression.
- **P4**: v0.4, market.
- **P5**: v0.5, editors.
- **Later**: no phase yet.

Complexity and maintenance are rough: low, med or high.

| Feature | Existing | Proposal | Benefits | Drawbacks | Dependencies | Complexity | Maintenance | Decision | Phase |
|---|---|---|---|---|---|---|---|---|---|
| Calc engine (PoB2 Lua → WebAssembly) | Done, 27/27 parity | Keep as the only calculator | Exact numbers, same-day patches | No JIT; 4.7 MB download | PoB2 releases | — | Low | **Retain** | — |
| Rust engine | M15, long-term | Don't start; revisit only if benchmarks miss budgets | Speed, ownership | Months of porting; breaks same-day patches | Benchmarks | High | High | **Postpone** | Later |
| Same-day PoB2 updates | Pinned version, parity in CI, bumped by hand | A scheduled workflow opens a version-bump PR; parity and preview run on it | Patch day stays a non-event | Corpus breaks when items are removed | GitHub Actions | Low | Low | **Modify** | P1 |
| Character input: PoB code | Done | Keep; add help for players without PoB desktop; accept pobb.in links if their terms allow | Works today | Needs PoB desktop or a build site | — | Low | Low | **Retain** | P1 |
| Account import (GGG OAuth) | M4 planned, draft unsent | Park until GGG accepts applications again; keep the draft | Automatic mode | Blocked by GGG | GGG | Med | Med | **Postpone** (blocked) | Later |
| Modes (automatic / assisted / manual) | Manual and assisted exist | No mode switch for now. The app is deterministic by default, AI is an optional layer, and automatic mode waits for account import | Simpler UI | Vision term not visible yet | Account import | Low | Low | **Modify** | P2 |
| Compare with a target | Done | Keep; add several targets and alternatives | Core journey | — | Build library | Med | Low | **Retain** | P3 |
| Diagnostics with confidence tiers | Problems list (rules) | Confirmed (PoB numbers against hard rules), likely (against the target or level benchmarks), potential (AI-raised, unmeasured), each shown differently | Trust; honest uncertainty | Benchmarks need data | Upgrade engine | Med | Med | **Modify** | P2 |
| Upgrade engine (deterministic ranking) | Not built; the example plan is fake | Measure every reachable notable, compatible support and target gear swap with `whatif`, then rank by objective. ~2 s per build | Answers "what next?" without AI, and gives AI ranked facts | Gear candidates beyond the target's items are hard | `whatif` (done) | Med | Med | **Add** | P2 |
| Multi-objective optimisation | None | Start with weights (damage, toughness, life) plus hard constraints (resistance cap, minimum life, later budget); show trade-offs as alternatives. No genetic search | Fits "best build" questions | Weights confuse new players | Upgrade engine | Med | Med | **Add** (simple first) | P2–P4 |
| Sandbox | None (steps can be previewed) | A copy of the build plus a list of changes; the original is never changed; export as a PoB code | Safe experiments | Needs engine "apply + export" | Engine API | Med | Low | **Add** | P2 |
| Levelling stages | None | Stages by level range; "what next at level N" | Matches how people play | Needs good stage data | Sandbox, library | High | Med | **Add** | P3 |
| AI advice (BYOK OpenRouter) | Done (uncommitted) | Keep; change the flow to "PoB ranks, AI chooses and explains"; add model fallbacks and a small test set of builds | Better answers on free models | Model churn | Upgrade engine | Med | Med | **Modify** | P2 |
| AI tool-calling agent | None | Optional mode for capable paid models; not the default | Open-ended questions | Several requests per question (free tier allows 50 a day); uneven tool support on free models; larger injection surface | — | High | Med | **Investigate** | P3+ |
| Key security | Key in browser, sent only to openrouter.ai, capped key | Add a Content Security Policy (connections only to our origin and openrouter.ai); keep keys out of exports, feedback and logs | Limits damage from any script bug | — | Hosting headers | Low | Low | **Modify** | P1 |
| Prompt injection | Build text (item names, notes) goes into the brief | Treat build text as data: drop free-text notes, cap lengths. Output is schema-bound and measured; nothing the model says is run | Pasted builds can't steer the AI | — | — | Low | Low | **Add** | P2 |
| Build indexing and browsing | None | poe.ninja builds are off-limits. Options: a guild-shared library, pasted guide links, or asking poe.ninja (draft exists) | "Compare with popular builds" | Permission needed | Permission | Med | Med | **Investigate** | P3 |
| Live research (patch notes, meta) | None | Optional, with sources cited, on paid models with web search; never shown as computed | Fresh context | Cost; accuracy | — | Med | Med | **Postpone** | Later |
| Prices (poe.ninja economy) | None | Its supported public API, cached by a small Worker if needed | Budget-aware plans | Rate limits | api. Worker | Med | Med | **Add** | P4 |
| Trade search | None | "Open on trade site" links built from stat weights; no API calls from us | Real upgrades | Players leave the app | Upgrade engine | Med | Med | **Modify** (links only) | P4 |
| In-game Build Planner export (`.build`) | None | Export the target or plan as `.build`; the player uploads or saves it | The plan follows the player in game | Experimental schema; ID mapping from PoB data | PoB data IDs | Med | Med | **Add** (check IDs first) | P3 |
| Loot filters | None | No filter editor; build-aware tips that link to FilterBlade / NeverSink (MIT) | Low effort | Small gain | — | Low | Low | **Postpone** | Later |
| Editors (tree, gems, items, config) | Read-only views | Keep M7–M10, after the upgrade engine; the sandbox covers quick what-ifs | Replaces PoB for some users | Large | — | High | High | **Retain** (later) | P5 |
| Storage | localStorage, one of each | IndexedDB library of builds, variants and plans; file export and import | Many builds, no 5 MB cap | Migration | — | Med | Low | **Modify** | P3 |
| Hosting | GitHub Pages workflow, Pages off | Cloudflare Workers static assets on poe2.ritzcar.dev; built in GitHub Actions; PR previews; rollback (§9) | Own domain, previews, headers, $0 | Token setup | Your Cloudflare token | Low | Low | **Modify** | P0/P1 |
| Developer homepage (ritzcar.dev) | None | A small static site in its own repo, same Cloudflare pattern | — | — | — | Low | Low | **Add** | P1 |
| api. and docs. subdomains | None | api. only when a proxy is needed (prices). docs. isn't needed: help lives in the app and repo | Fewer moving parts | — | — | Low | Low | **Postpone** | P4 / Later |
| Accessibility | Keyboard-friendly, colour-blind-safe diffs | WCAG 2.2 AA audit, screen reader pass on plan and AI, reduced motion | Wider audience | — | — | Med | Low | **Modify** | P2 |
| Telemetry | None | Stay with none; opt-in error reports later | Privacy | Less insight | — | — | — | **Retain** | — |
| Project docs | Plan, product, design, reports | `PROJECT_CONTEXT.md` (one page), `docs/decisions/` (one file per decision), MILESTONES roadmap updated | Faster sessions, fewer re-decisions | Upkeep | Approval | Low | Low | **Add** | After approval |
| Community | Public repo, MIT, issue forms, feedback page | CONTRIBUTING, code of conduct, starter issues, preview links on PRs | Contributors | Review load | — | Low | Low | **Add** | P1–P2 |
| Mobile | Desktop first | Read-only plan on phones (check while playing on PC) | Fits the second-screen habit | Layout work | — | Med | Low | **Investigate** | P3 |
| Desktop app (Tauri) | M13 | Browser covers it | — | — | — | — | — | **Postpone** | Later |
| Crafting simulator | M14 | — | — | — | — | High | High | **Postpone** | Later |
| Trade automation, sniping, scraping internal endpoints | — | Against GGG's and poe.ninja's terms | — | Account bans, blocks | — | — | — | **Reject** | — |
| Writing into the game's folders from an app | — | GGG treats executables that touch game files as a ToS breach. Downloads only | — | — | — | — | — | **Reject** | — |
| Storing users' keys on a server | — | Keys stay in the browser and go only to OpenRouter | — | — | — | — | — | **Reject** | — |

## 4. Key architectural decisions

Each decision has a recommendation; the alternatives are noted where they're real.

- **D1. One calculator: PoB2 in WebAssembly.**
  - No Rust engine and no hand-written formulas.
  - Benchmarks gate any change: a whole-tree node-power map in under 5 s, and a recalculation in under 150 ms.
  - If ranking ever gets slow, use cheaper fixes first: more engine workers, caching, pruning candidates.
- **D2. Rank first, then explain.**
  - The upgrade engine ranks measured candidates with no AI involved.
  - AI turns the player's question into objectives and constraints, picks from the ranked list, and explains it in plain words.
  - Anything AI proposes outside the list is still measured, or left out with a reason.
  - This keeps free models useful and stops made-up numbers.
- **D3. One request per question by default.**
  - A tool-calling loop costs several requests per question; the free tier allows 50 a day.
  - Tool calling becomes an optional "deep" mode for paid models, after P2.
- **D4. A build is a PoB code plus a list of changes.**
  - The PoB build stays the canonical document.
  - A sandbox, alternative or levelling stage is a base build plus changes, applied in the engine and exported as a PoB code.
  - The original is never changed.
  - Steps already carry the data needed (`UpgradeStep` has the change).
- **D5. IndexedDB for the library** once there's more than one build. localStorage is capped at about 5 MB.
- **D6. Cloudflare Workers static assets for hosting.**
  - GitHub Actions builds the site, because it needs Docker for Emscripten and native LuaJIT for parity, then deploys with Wrangler.
  - Static assets need no Worker script, so the free request limit doesn't apply.
- **D7. No backend for the MVP.**
  - A small Worker on api.ritzcar.dev appears only when a permitted data source needs a proxy or cache (prices, P4).
  - It never sees keys or builds.
- **D8. Permitted sources only:**
  - PoB codes the player pastes;
  - GGG's documented APIs and file formats;
  - poe.ninja's public economy API;
  - links out to the trade site.
- **D9. In-game export through `.build` downloads**, never written into game folders by us.
- **D10. Docs as the project's memory.**
  - `PROJECT_CONTEXT.md` gives any contributor, or AI session, the essentials on one page.
  - Each decision gets a short record in `docs/decisions/`.

## 5. Assumptions to validate

| Assumption | Status | How to check |
|---|---|---|
| Cloudflare's free plan fits the site | **Verified.** Free plan: 20,000 files per version, 25 MiB per file. Our build: 78 files, 8.6 MB, largest file 4.7 MB | — |
| ritzcar.dev has no DNS records to disturb | **Verified.** Registered today with Cloudflare Registrar; Cloudflare nameservers; no records yet | — |
| Ranking candidates is fast enough | **Verified in Node** (12–23 ms each, 1–2 s per build) | Repeat in the browser, and on a slower laptop |
| Memory is fine on modest machines | **Unverified.** The Node benchmark peaked at 724 MB of Lua heap; the browser held 109 MB live after a GC in M0 | Profile the browser during ranking; consider a lower GC pause (M0 finding) |
| Account import is possible | **False for now.** GGG isn't processing new OAuth applications | Recheck GGG's docs each league |
| Players can get a PoB code | **Unverified, and the biggest product risk.** New players may not have PoB desktop | Ask the guild at release; write a "get your code" guide; track feedback |
| Free models handle our JSON shape reliably | **Unverified** (only mocked so far) | Real-key test: 4 recommended free models × 10 builds; count usable steps |
| PoB2 ships 1.0 support quickly | **Unverified.** PoE 2 1.0 is on 11 December | Watch PoB2 releases; tell the guild in the release post |
| Our problem rules still hold in 1.0 | **Unverified.** The resistance cap and penalties may change | Re-check `RESIST_CAP` and problem rules against PoB2 1.0 data |
| PoB data has the IDs `.build` needs (passive IDs, gem item IDs) | **Unverified** | Look up the IDs in PoB's tree and gem data; export one build and load it in game |
| pathofexile2.com accepts uploaded third-party `.build` files | **Likely** (the docs mention uploading your own) | Try it with one file |
| poe.ninja's economy API can be called from the browser | **Unverified** (CORS) | One test request; else a caching Worker |

## 6. Recommended MVP

**The MVP answers "What should I do next to get stronger?" reliably, with no AI key, and AI makes the answer friendlier.**

What's in:

1. Paste your character and, optionally, a target build. This already works.
2. **Ranked next steps from PoB.** The candidates are reachable notables, compatible supports and the target's gear, ranked by a balanced objective, with "fix resistances first" as a hard rule. These replace the example plan for real characters.
3. **Diagnostics at the confirmed tier**, from PoB's numbers, with a clear look reserved for likely and potential problems.
4. **A sandbox.** Apply steps to a copy, see the numbers and export a PoB code. The original never changes.
5. **AI advice, optional**, picking from and explaining the ranked steps. Free models are the default.
6. **Hosting** on poe2.ritzcar.dev with PR previews and one-command rollback.
7. **PoB2 1.0 support** as soon as PoB2 releases it.

What's out of the MVP: account import (blocked), trade, prices, loot filters, editors, live research, levelling stages, a multi-build library, Rust.

**Done when** a guildmate pastes a character and gets at least three measured next steps in under a minute, without an AI key. The numbers must match PoB desktop.

## 7. Phased roadmap

These are rough ranges, not promises. 1.0 week will be dominated by PoB2's update and guild feedback.

| Phase | When | Goal | Contents |
|---|---|---|---|
| **P0 · Guild release** | By 10 Dec | Guildmates can use it | Commit AI advice; real-key test; go live (Cloudflare or Pages, see Q1); Discord link; release post |
| **P1 · Launch week** | 11–20 Dec | Survive 1.0 | PoB2 1.0 update; fix feedback; Cloudflare move if not done in P0; Content Security Policy; ritzcar.dev homepage; the automatic version-bump PR; `PROJECT_CONTEXT.md` and decision records |
| **P2 · v0.2 "Next best step" (the MVP)** | Jan | Answer "what next?" without AI | Upgrade engine; diagnostics tiers; sandbox; AI on ranked candidates with fallbacks; injection hardening; accessibility audit |
| **P3 · v0.3 Progression** | Feb | Plan across time | IndexedDB library; alternatives and several targets; levelling stages; `.build` export; read-only phone view; build library (if permitted) |
| **P4 · v0.4 Market** | Mar | Budget-aware upgrades | poe.ninja prices (api. Worker if needed); trade-site links from stat weights; budget constraint |
| **P5 · v0.5 Editors** | Spring | Replace PoB for planning | M7–M10 from MILESTONES.md |
| **Later** | — | — | Optional AI tool-calling mode; live research; loot filter tips; desktop; crafting; Rust (only if benchmarks demand it); account import (when GGG reopens applications) |

How this maps onto MILESTONES.md:

- M3 (viewer) and M5 (compare) exist in a lighter form.
- M6's upgrade ranking moves up and becomes P2.
- M4 is blocked.
- AI advice and the sandbox are new.
- M7–M15 keep their order.

## 8. Research validation

| Claim | Finding | Source |
|---|---|---|
| Cloudflare free static asset limits | 20,000 files per Worker version (paid: 100,000); 25 MiB per file; static asset requests free and unlimited | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Sep 2025 changelog](https://developers.cloudflare.com/changelog/2025-09-02-increased-static-asset-limits/) |
| Workers Builds (Cloudflare's own CI) | Free: 3,000 build minutes a month, 1 concurrent build, 20-minute timeout; preview URLs per branch when non-production builds are on | [Builds limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/), [preview URLs changelog](https://developers.cloudflare.com/changelog/post/2025-07-23-workers-preview-urls/) |
| GGG OAuth | New applications aren't being processed; `account:characters` with realm `poe2` exists for approved clients | [Developer docs](https://www.pathofexile.com/developer/docs), [Authorization](https://www.pathofexile.com/developer/docs/authorization), [Reference](https://www.pathofexile.com/developer/docs/reference) |
| Third-party rules | A visible "not affiliated with or endorsed by Grinding Gear Games" statement; no implied endorsement; no reverse-engineering undocumented endpoints; web apps are the safest kind of tool; GGG's IP can't generate commercial revenue | [Developer docs](https://www.pathofexile.com/developer/docs) |
| In-game Build Planner | `.build` JSON, version 1 (experimental): name, ascendancy, passives, skills with supports, inventory slots, each with level ranges and notes; for builds from third-party sources; upload on pathofexile2.com or save to the BuildPlanner folder | [Game docs: file formats](https://www.pathofexile.com/developer/docs/game) |
| poe.ninja | Economy endpoints are the supported public API (PoE 1 and 2); builds, character and PoB endpoints are internal, not for third parties | [poe.ninja API docs](https://poe.ninja/docs/api) |
| Loot filters | NeverSink's PoE 2 filter is MIT; FilterBlade customises it and keeps changes across updates | [NeverSink's thread](https://www.pathofexile.com/forum/view-thread/3693141), [releases](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2/releases) |
| PoE 2 1.0 | Friday 11 December 2026: free to play, Duelist and Shadow, passive tree overhaul, 40 new uniques | [RPG Site](https://www.rpgsite.net/news/21188-path-of-exile-2-reaches-its-10-full-release-on-december-11) |
| Similar tools | pob-web (PoE 2): PoB in the browser via WebAssembly, the same approach as ours (not reviewed in depth). poe2buildplanner.com: PoB → `.build` converter. Community MCP servers pair AI with PoB locally (Python or Node, PoB installed). pob.cool is PoE 1 only | [pob-web (krauthaufen)](https://github.com/krauthaufen/pob-web), [converter thread](https://www.pathofexile.com/forum/view-thread/3931151), [poe2-mcp](https://pypi.org/project/poe2-mcp/), [pob-web (atty303)](https://github.com/atty303/pob-web) |
| Engine speed | 12–23 ms per `whatif`; 85 candidates in 1.0–1.9 s; Lua heap peak 724 MB (Node, 6 corpus builds) | Measured locally, 2026-12-05 |

**Where POETool stands out**

- A guided, plain-language plan.
- PoB-exact numbers with nothing to install.
- AI that only suggests what PoB has measured, and that works on free models.

The local MCP servers are the closest in spirit, but they need an install and a paid AI client.

## 9. Deployment: ritzcar.dev and poe2.ritzcar.dev

**Recommended: Cloudflare Workers with static assets, built and deployed from GitHub Actions.**

- **Why not Cloudflare's own Git builds?**
  - Our build needs Docker, for Emscripten and the native LuaJIT parity check.
  - It also has to stay inside a 20-minute timeout.
  - GitHub Actions already does all of it, free for public repos.
- **Why not GitHub Pages?**
  - It has no PR previews and no custom headers (for the Content Security Policy).
  - It isn't switched on yet anyway, so nothing is lost.

How it works:

```
push to a branch or PR ──> Actions: typecheck, parity, build ──> wrangler versions upload --preview-alias pr-N
                                                                  └─> preview URL comment on the PR
merge to main ───────────> Actions: same checks ──────────────> wrangler deploy ──> poe2.ritzcar.dev
something broke ─────────> wrangler rollback (or one click in the Cloudflare dashboard)
```

Configuration:

- **One Worker**, named `poetool`, with `assets.directory = apps/web/dist`.
- **A custom domain route** for `poe2.ritzcar.dev`. Cloudflare creates the DNS record and certificate itself, so no hand-made DNS records are needed.
- **The base path becomes `/`**, instead of `/PoETool/`.
- **A `_headers` file** sets the security headers:
  - a Content Security Policy that allows connections only to our own origin and `openrouter.ai`;
  - `wasm-unsafe-eval` for the engine;
  - no third-party scripts.
- **"Connect with OpenRouter"** uses the current address as its return URL, so it works on the new domain with no registration.
- **Preview URLs** live on `workers.dev`. They're public by default; Cloudflare Access (free for up to 50 users) can lock them if needed.

The ritzcar.dev homepage:

- A second small Worker serving a static site, from its own repository, with the same pattern.
- `www` redirects to the apex with a free redirect rule.

Cost: **$0 recurring** on the free plan. The only cost is the domain's yearly renewal at Cloudflare's at-cost price.

What only you can do (account authorisation):

1. **Create a Cloudflare API token.**
   - Cloudflare dashboard → My Profile → API Tokens → "Edit Cloudflare Workers" template.
   - Limit it to your account and the ritzcar.dev zone.
2. **Add two GitHub repository secrets:** `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
3. **Optional:** in GitHub, require the CI check before merging to `main`.

What I'd do after approval:

- Add `wrangler.jsonc` and `_headers`.
- Switch the deploy workflow to Wrangler and add PR previews.
- Change the base path.
- Update the README, the guild checklist and the links.
- Verify the live site.

I make no DNS changes beyond the Worker's own custom-domain record.

**Development workflow** (request → AI implements → tests → commit → preview → merge → deploy):

- Each change goes on a branch, CI runs parity and the build, the PR gets a preview link, and merging deploys.
- For me to run this end to end, I need your standing OK to push branches and open PRs.
- Merging stays with you unless you say otherwise.

## 10. Challenging the assumptions

- **"Automatic mode" can't be automatic yet.** Character data from the game needs OAuth, which is closed. Make the two loops we *can* do excellent:
  - game → POETool: a painless PoB code;
  - POETool → game: `.build` export.
- **New players may not own PoB desktop.** This is the biggest onboarding gap. A target-first start helps: pick a guide build, and the app says what to do at your level even before it has seen your character.
- **AI is not the product; the ranking is.** If the upgrade engine is good, AI becomes a friendly explainer that free models can handle. If it's missing, AI is guessing with a fact sheet.
- **"Best build possible" needs a definition.** Ask for the player's goal (clear the campaign, map faster, survive bosses) instead of showing weight sliders. The goal sets the weights.
- **Tool-calling agents are tempting, and costly on the free tier.** A 6-step loop turns 50 free questions a day into about 8.
- **Indexing popular builds depends on permission.** Without poe.ninja's agreement, the realistic version is a library the guild shares, and guide links players paste.
- **Rust solves a problem we don't have.** Ranking takes about 2 s. Memory is the thing to watch.
- **Loot filters are a solved problem.** FilterBlade does it well; at most, link to it with build-aware tips.
- **Docs and preview subdomains add upkeep without users asking for them.** Start with poe2. and the apex only.

## 11. Questions to settle first

1. **Go-live for the guild release (9–10 Dec):** straight to poe2.ritzcar.dev (you create one API token and two secrets), or GitHub Pages first and Cloudflare after launch?
2. **MVP focus after launch:** the upgrade engine, sandbox and tiered diagnostics (recommended), or something else first (prices and trade, editors, or levelling)?
3. **Account import:** accept that PoB-code paste is the main path for now, and invest in onboarding and `.build` export instead?
4. **Audience for the next months:** the guild first (faster feedback, AI defaults tuned for them), or new players broadly?
5. **ritzcar.dev homepage:** its own repository? What should it hold (links, projects, about)?
6. **Workflow authority:** may I push branches and open PRs on my own for approved work, with merges staying with you?

**Answers (2026-12-05):**

1. poe2.ritzcar.dev (D6).
2. Left to Claude, which chose the upgrade engine, tiered diagnostics and sandbox (D13).
3. Yes (D11).
4. New players broadly, with guildmates as the first users (D12).
5. Not sure yet, so postponed (D14).
6. Yes (D15).
