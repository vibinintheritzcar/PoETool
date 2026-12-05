# Decisions

The decisions that shape POETool, newest group first. Each entry says what was decided, why,
and when to revisit it. To change one, add a new entry that supersedes it; don't edit history.

The 25 decisions from the original planning session are in [MILESTONES.md §2](../MILESTONES.md#2-decisions).
Where an entry below conflicts with one of them, the entry below wins, and the conflict is noted.

## 2026-12-05: direction review

Approved by the project owner after [the vision review](vision-review.md), which has the full
reasoning, gap analysis and sources.

### D1 · One calculator: PoB2 in WebAssembly

- **Decision:** Path of Building PoE2's Lua engine, run unchanged in the browser, stays the only
  source of numbers. No Rust engine and no hand-written formulas for now.
- **Why:** it's exact (27/27 parity) and gets PoB2's patches the same day. It's also fast enough:
  one "what if" takes 12–23 ms, and ranking about 85 candidates takes 1–2 s.
- **Revisit when:** a node-power map of the whole tree misses 5 s, or a recalculation misses
  150 ms, *after* the cheaper fixes (more engine workers, caching, pruning candidates).

### D2 · Rank first, then explain

- **Decision:** a deterministic upgrade engine measures candidate changes with `whatif` and ranks
  them. AI turns the player's question into goals, picks from the ranked list and explains in
  plain words. Anything AI proposes outside the list is measured too, or left out with PoB's reason.
- **Why:** free models can do this reliably, it rules out made-up numbers, and the core answer
  works without an AI key.

### D3 · One AI request per question by default

- **Decision:** the build's facts go to the model in one request, and it returns schema-bound
  JSON. A tool-calling agent is a possible later "deep" mode for paid models, not the default.
- **Why:** OpenRouter's free tier allows 50 requests a day (1,000 after $10 of credit), and a
  tool loop spends several per question. Tool support on free models is uneven.

### D4 · A build is a PoB code plus a list of changes

- **Decision:** the PoB build stays the canonical document. Sandboxes, alternatives and levelling
  stages are a base build plus changes, applied in the engine and exported as a PoB code. The
  original is never changed.
- **Why:** PoB-code round trips stay exact, and every variant can be opened in PoB desktop.

### D5 · IndexedDB for the build library

- **Decision:** move from localStorage to IndexedDB when the library arrives (P3). File export
  and import come with it.
- **Why:** localStorage holds one of each and is capped at about 5 MB. Planning decision 19
  (browser-only saving) still holds.

### D6 · Hosting: Cloudflare Workers static assets at poe2.ritzcar.dev

- **Decision:** the app is served as static files at https://poe2.ritzcar.dev on Cloudflare's free
  plan. GitHub Actions builds it (Docker is needed for Emscripten and the parity check) and deploys
  with Wrangler. Pull requests get workers.dev previews. Rollback uses Wrangler or the dashboard.
  Setup is in [deploy.md](deploy.md).
- **Why:** it's free, uses the owner's domain, gives previews and custom security headers, and
  has room to spare (20,000 files and 25 MiB per file; we ship under 100 files and 9 MB).
- **Supersedes:** Cloudflare Pages in MILESTONES §4, and the GitHub Pages workflow.

### D7 · No backend for the MVP

- **Decision:** no server. A small Worker on api.ritzcar.dev appears only when a permitted data
  source needs a proxy or cache (prices, P4). It never sees keys or builds.
- **Supersedes:** planning decision 25 (proxy from the start).

### D8 · Permitted data sources only

- **Allowed:**
  - PoB codes the player pastes;
  - GGG's documented APIs and file formats;
  - poe.ninja's public economy API;
  - links out to the official trade site;
  - OpenRouter with the player's own key.
- **Rejected:**
  - trade automation or sniping;
  - poe.ninja's internal build and character endpoints;
  - scraping or reverse-engineering undocumented endpoints;
  - any app that writes into the game's folders;
  - storing players' keys on a server.
- **Why:** GGG's developer docs forbid reverse-engineering, and treat executables that touch game
  files as a ToS breach. poe.ninja keeps its build data internal.
- **Supersedes:** planning decision 17 (poe.ninja ladder builds as a source) until poe.ninja
  agrees, and in-app trade search in decision 12 (now links only).

### D9 · In-game Build Planner export via `.build` downloads

- **Decision:** export a target or plan in GGG's documented `.build` JSON format (version 1,
  experimental). The player uploads it on pathofexile2.com or saves it to their BuildPlanner
  folder. We never write game files.
- **Why:** the plan follows the player into the game, the one "automatic" loop we can offer.
- **First:** check that PoB's data has the IDs the format needs (P3).

### D10 · Docs are the project's memory

- **Decision:**
  - [PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md): the one-page brief for any contributor or AI session.
  - This file: decisions.
  - [MILESTONES.md](../MILESTONES.md): the plan.
  - [PRODUCT.md](../apps/web/PRODUCT.md) and [DESIGN.md](../apps/web/DESIGN.md): product and design.
- **Why:** work is mostly done by AI sessions that start cold, so settled questions shouldn't
  be reopened.

### D11 · Pasting a PoB code is the main way in

- **Decision:** account import is postponed. Effort goes into making PoB codes easy (a "get your
  code" guide, accepting pobb.in links if their terms allow) and into `.build` export.
- **Why:** GGG's developer docs say they are currently unable to process new OAuth applications.
- **Supersedes:** planning decision 11 (account import in an early milestone).
- **Revisit:** each league, by checking GGG's developer docs.

### D12 · Audience: new players broadly; guildmates first

- **Decision:** the product is for new PoE 2 players in general. The owner's guildmates are the
  first users, from the 1.0 launch (11 December 2026), and the main source of early feedback.
- **Supersedes:** planning decision 23 (personal use first). The site and repo are public.

### D13 · MVP: v0.2 "Next best step"

- **Decision:** the MVP answers "What should I do next to get stronger?" reliably, with no AI
  key. It has:
  - the upgrade engine (D2);
  - diagnostics tiered as confirmed, likely and potential;
  - a sandbox (D4);
  - AI advice choosing from and explaining the ranked steps.
- **Done when:** a player pastes a character and gets at least three measured next steps in under
  a minute, without an AI key, with numbers that match PoB desktop.
- **Note:** the owner left the MVP focus to Claude, which chose this from the review.

### D14 · ritzcar.dev homepage: postponed

- **Decision:** the apex domain stays empty until the owner decides what it should hold. When it
  happens, it's a separate small site in its own repository, with the same Cloudflare pattern.

### D15 · How work gets done

- **Decision:** approved work is implemented on a branch, checked by CI (parity, typecheck,
  build), opened as a pull request with a preview link, and merged by the owner. Merging to `main`
  deploys. Claude may commit, push branches and open pull requests for approved work without
  asking. It never pushes to `main`.

### D16 · Players' keys stay in their browser

- **Decision:**
  - The OpenRouter key is kept in the browser (remembered only if the player chooses) and sent
    only to openrouter.ai.
  - The site's Content-Security-Policy allows connections only to the site itself and
    openrouter.ai. New outside services must be added there on purpose.
  - Keys never go into exports, feedback reports, logs or shared builds.

### D17 · OpenCode Go as a second AI provider

- **Decision:** Offer OpenCode Go alongside OpenRouter at the owner's request. Each provider has its
  own key and selected model. Keep keys in tab memory and send them only to their own provider over HTTPS.
- **Model choices:** Free chat models come from OpenRouter. Go calls use the player's own plan,
  including any Extra Usage they enable. Show models with lower-cost choices first.
- **Supersedes:** D16's OpenRouter-only origin rule and remembered keys, and D8's single AI provider.
  Keep both approved origins in `connect-src`. Persist only the user's provider and model preferences.
