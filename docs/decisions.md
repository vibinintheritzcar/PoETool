# Decisions

The decisions that shape POETool, newest group first. Each entry says what was decided, why,
and when to revisit it. To change one, add a new entry that supersedes it; don't edit history.

The 25 decisions from the original planning session are in [MILESTONES.md §2](https://github.com/vibinintheritzcar/PoETool/blob/4b4c87fa05a8c2194a790a82cb9d68ba40af0dab/MILESTONES.md#2-decisions).
Where an entry below conflicts with one of them, the entry below wins, and the conflict is noted.

## 2026-12-06: the direction, settled

### D44 · How the site is organised: a header, one current character, tools grouped by activity

- **Decision** (the owner, 6 December 2026, answering eight questions):
  1. **Navigation:** a top header with the logo, the tool groups, **Ask AI** and Settings; a menu
     button on phones. The left rail and its numbered journey go.
  2. **One current character**, shown in the header (name, class, level). Clicking it switches
     between saved builds or pastes a new one. Every tool that needs a character uses it.
  3. **Character tool:** Overview, Tree, Gear and Skills become tabs of one tool, since they're
     views of the same character. The planner is a separate tool.
  4. **Groups by activity:** *Build* (Character, Planner), *Items* (gear checks, item checker,
     crafting), *Maps & farming*, *Levelling*.
  5. **Planner:** opens on the ranked upgrades for the current character. Comparing with a target
     build is an option on that page. There are no numbered steps.
  6. **AI:** the chat panel stays beside every page, opened from **Ask AI** in the header, and it
     knows which tool you're on. AI settings move under Settings.
  7. **Home:** with a character open, its card comes first (top issue, next upgrade, Resume), and
     the tool groups below. Without one, the tool groups and an "Open a build" action.
  8. **New tools:** aim to build the backlog (item checker, crafting helper, map mod check,
     levelling guide) before PoE 2 1.0 on 11 December. Only working tools appear on the site.
- **Supersedes** the journey navigation (character → target → plan as the site's frame) and the
  hub spec's flat list of five tools and its "Tools" home label.
- **Next:** revise the hub spec to match and mock it up for approval, then build the structure in
  one pull request from `main`.

### D43 · A toolbox for every PoE2 player, with an AI assistant that uses the tools

- **Decision:** POETool is a **toolbox of separate tools**, each useful on its own, plus an **AI
  assistant** that helps with anything a player needs (builds, farming, trading, crafting,
  mapping, levelling) and can **use the tools** to answer. It is for **all PoE2 players, new and
  experienced**. The owner decided this on 6 December 2026.
- **What that means:**
  - The character tools (planner, tree, gear, skills) are some of the tools, not the frame of the
    whole site. New tools don't need a character unless their job does.
  - The AI's numbers come from the tools and PoB, never its own estimates (principle 2). Answers
    no tool can check stay labelled as unchecked (D37). Trading help means explaining and linking
    to the official trade site, never automating it (D41).
  - Plain language by default and depth on demand (principle 3), so a new player isn't lost and an
    experienced one isn't slowed down.
- **Pace:** build freely; no freeze. What comes next is decided from the guild's requests after
  1.0 week, not from a fixed list.
- **Supersedes:** D40's "centred on your character" and its ordered list of tools (the item
  checker, map mod check, crafting helper and levelling guide become a backlog, not an order);
  PRODUCT.md's newer-player audience; the remaining freeze wording in D33 and D42.
- **Open, decided later:** the home page and navigation (the toolkit hub spec is under review,
  not scheduled); what happens to the character → target → plan journey (likely moves inside the
  planner); how the AI calls tools (OpenRouter tool calls that run PoB measurements).
- **Keeping it tidy:** one topic per pull request, each based on `main` (no stacked PRs); every
  direction change gets an entry here before work starts.

## 2026-12-06: the guild test

### D42 · Guild test from 9 December; the feature freeze is lifted

- **Decision:** 3–5 guildmates get https://poe2.ritzcar.dev on 9 December 2026, with #43, #44
  and #45 merged. They play freely with their own characters, desktop first; AI is optional.
  Feedback goes through the site: GitHub issue links plus a built-in form that needs no account.
  Discord links are removed. The owner decided this on 6 December 2026.
- **Supersedes D33:** the feature freeze is lifted now, not after five guildmates. Fixes from the
  test still come before new tools, and D40's order (item checker first) stands.
- **Why:** the owner wants feature work to continue alongside the test, and players shouldn't
  need a GitHub or Discord account to say something is wrong.
- **The form** is POETool's first server code: a small Worker (`worker/index.js`) for `/api/*`
  only, holding a GitHub token that can only create issues. It stores nothing. Spam protection is
  a hidden field, a same-origin check and five reports a minute per address, not Turnstile, so no
  outside service or CSP change is needed; add Turnstile if spam gets through.
- **Revisit** after the 1.0 launch week.

## 2026-12-06: a full PoE2 helper

### D41 · Datamined game data is allowed; scraping other sites still isn't

- **Decision:** POETool may use game data exported from the game's files by open tools, such as
  PoB2's own exporter (`vendor/pob2/src/Export`) or RePoE's PoE2 export, and art extracted from a
  local game install at build time. It still may not scrape other sites (poe2db pages or their
  image servers), automate trade, or touch the running game. The owner decided this on
  6 December 2026.
- **Why:** PoB2's data, which every number here already comes from, is itself exported from the
  game files, and datamining sites like poe2db operate openly. GGG's objections are to client
  tampering, automation and trade abuse, not to showing game data.
- **Supersedes** D8's rejection of reverse-engineering, for exported game data and art only.
  D8's other rules stand (no undocumented web endpoints, no scraping, no trade automation).
- **First use:** item pictures (D39). GGG's image server only serves links its API signs, but
  RePoE also hosts the pictures it exported, as WebP. `tools/pipeline/item-art.mjs` copies the
  ones PoB2 knows (every unique, all but five PoB-only base variants; about 1,000 files, 12.5 MB)
  into `apps/web/public/item-art/`, committed and served by POETool, so players' browsers never
  contact RePoE or GGG and the CSP is unchanged. Rerun it on patch day (`pnpm catalog:items`).
  The owner chose RePoE on 6 December 2026, as an exception to the D33 freeze.

### D40 · POETool becomes a full PoE2 helper, centred on your character

- **Decision:** POETool grows from a build planner into a PoE2 helper. Every tool uses the
  player's character or PoB2's game data; a question that needs neither goes to the AI chat
  (D37, D38). The owner chose this on 6 December 2026.
- **First tools, in order:**
  1. **Is this item an upgrade?** Paste an item copied in game; PoB measures it against what
     you wear, including resistances you'd lose.
  2. **Map mod check:** paste a map's mods and see which are dangerous for your build.
  3. **Crafting helper:** what can roll on a base, possible tiers, and what an essence or rune adds.
  4. **Campaign and levelling guide:** quest rewards and where to get them, with a checklist.
  5. Later, with permission or extraction: poe.ninja prices, item pictures, build discovery.
- **Out of scope:** anything D8 still rules out (scraping, trade automation, overlays that read
  the game), and reference pages copied from other sites.
- **Timing:** the D33 freeze holds until the guild has used the site after the 1.0 launch; the
  item checker comes first after that. Each tool leads with its answer (principle 3).
- **Supersedes** D33's "one job" scope, but not its freeze. The name stays POETool.

## 2026-12-06: ranked next steps

### D39 · Items are drawn as Path of Building's tooltip, with the game's pictures

- **Decision:** the gear page and gear steps show each item as the game does: a header in the
  rarity's colour, then PoB's own tooltip text (properties, requirements, modifiers, corruption,
  flavour text). A gear step shows the item it would leave in the slot, with the new modifier
  highlighted, from `host.lua`'s `tooltip` kind `change` (which never adds the item to the build).
  The owner asked for this on 6 December 2026, during the D33 freeze.
- **Why:** players recognise items by their tooltip; a grey box with one line didn't say what to
  get. Everything shown comes from PoB, so it matches desktop PoB (principle 1).
- **Item level and "Requires:"** are shown as the game shows them: `host.lua` adds PoB's item
  level under the properties (PoB's tooltip leaves it out), and the card adds the colon.
- **Pictures** sit under the text, as poe.ninja shows them: a unique's own picture, otherwise its
  base type's. They first looked blocked (no documented poe.ninja API; GGG's image server only
  serves signed links); D41 allowed exported game data, and RePoE hosts the pictures.

### D38 · One AI chat beside every page, with follow-ups

- **Decision:** the AI is a chat panel that opens from an **Ask AI** button on any page: a third
  column on wide screens, a sheet from the right otherwise. Its header has the model picker. The
  AI advice page becomes **AI settings** (key, model list, what gets sent) and leaves the rail.
  Each question is still one request (D3); the last three questions and answers about the same
  character go with it, so follow-ups work. Questions work with no character open (general only).
  The conversation stays in the tab (sessionStorage). The owner asked for this on 6 December 2026,
  during the D33 freeze.
- **Why:** the owner found the AI hidden on one tab and duplicated by the settings page.
- **Supersedes** the AI panel on the plan from D30's UI; D30's rules (explain ranked steps,
  measure new suggestions) are unchanged. The default paid model is now DeepSeek Flash (D36).

### D37 · The AI answers general game questions, labelled as unchecked

- **Decision:** the AI panel also answers questions that aren't about changing the build (where
  to farm, what to craft or buy). The model marks each answer `"topic": "build"` or
  `"general"`; a general answer says plainly that Path of Building can't check it and that game
  details change between patches. Build suggestions are still measured with `whatif` (D30).
- **Why:** players asked the AI about maps and materials and got nothing useful. Refusing helps
  no one; labelling keeps principle 1 (never show an estimate as exact).
- **Revisit** if general answers are often wrong: a patch-synced game-data layer (Gemini's
  AI-005) would ground them, but it's a new feature under D33.

### D36 · The model picker shows a short, checked list the player can change

- **Decision:** pickers show a recommended handful of free models (verified against OpenRouter's
  live catalogue) plus the player's choices from a checklist on the AI page. Each model shows
  how it did the last time it was asked on this device. `tools/ai/models.mjs` and the manual
  "Check which free AI models answer" workflow list OpenRouter's free models and probe them.
- **Why:** free models come and go and are often busy upstream; 300 entries in a picker didn't
  help a new player choose. The rate-limit message now says whose limit was hit, because an
  upstream 429 read as "you used your 50 a day" when the player hadn't asked anything.
- **Revisit** when the recommended list goes stale: run the workflow and update
  `RECOMMENDED_FREE` in `apps/web/src/ai/openrouter.ts`.

### D35 · Previews stay on the poetool Worker, with the one deploy token

- **Decision:** PR previews are unpublished versions of the `poetool` Worker, uploaded with the
  existing `CLOUDFLARE_API_TOKEN`. PR #34's separate `poetool-preview` Worker and preview token
  are not used. The owner chose this on 6 December 2026.
- **Why:** one token and one Worker for a solo repository. Only the owner and the agents push
  branches, previews never run for forks, and the preview job publishes with the base branch's
  config and locked CLI, so a PR can't change how it deploys.
- **Cost:** PR checks hold a token that could also deploy production. **Revisit** if anyone
  else gets push access, by giving previews their own Worker and token again (see PR #34).

### D34 · The example is a practice view, one click from the import page

- **Decision:** "Try the example" opens `?practice=1` in the same tab: the bundled builds (D25),
  calculated like any paste, with nothing saved. **Back to my build** returns to the player's own
  journey. Older `#/…?example=1` links open the same view. The import page offers it under the code
  form; the walkthrough and Settings link to it too. Supersedes PR #34's "separate tab, Settings only".
- **Why:** a new player without a code yet had no way to see what POETool does except the
  first-visit walkthrough. Practice mode keeps #34's guarantee that the example never replaces a
  real character.
- **Revisit** if guildmates confuse the example with their own build.

### D33 · Focus: one job, no new features until the guild has used it

- **The job:** a new player who doesn't know why they keep dying pastes their character and leaves
  with a concrete next step, without learning PoB (PRODUCT.md). Everything is judged against that.
- **What happened:** on 5 December we built ten features in a day (D24–D31) with no real player
  having used the site yet. Most serve the job (check-up, ranking, trade links, `.build`, AI
  explaining the steps). Some serve PoB users instead: steps together with a PoB code, pairs,
  guide stages, the stat-name switch (removed).
- **Decision:**
  - **Feature freeze** until five guildmates have used it and answered three questions (what did
    you paste, what did you do next, what did you open instead). Until then only fixes,
    simplification and the 1.0 update.
  - **The plan page leads with the steps.** Order: check-up, ranked steps, Ask for advice,
    everything your target has. "Try them together" (a PoB user's tool) is collapsed at the end.
  - **Developer tools stay out of the player's way:** the Engine lab link leaves the rail
    (`#/lab` still works).
  - **Before release, the human checks** in guild-release.md: a real character, a real AI key, a
    phone, one trade link, the `.build` file in the game.
- **Done when** a guildmate goes from paste to a next step they understand in under a minute,
  without help. The vision review's MVP test, now measured on a real person.

### D32 · No editors: we advise, PoB and the game edit

- **Decision:** P5 (tree, gem, item and config editors; milestones M7–M10) is dropped. Players
  change their build in Path of Building or in the game. We hand changes back as a PoB code
  ("Try them together", D26) and an in-game Build Planner file (D28).
- **Why:** editors would rebuild PoB, worse and at great cost, and Codex's audit reached the same
  conclusion. Players already have PoB; what they lack is "what next, and why", which is ours.
- **Not even small in-app edits for now** (click a passive, swap a support, paste an item). Our
  player acts in the game, not in an editor, and the ranked plan already answers "what do I
  change?". Revisit only if guildmates ask to try their own ideas.
- **Status:** decided by Claude on 5 December 2026, with the owner's go-ahead to decide by the
  vision.


### D31 · Steps that pay off together are measured, not guessed

- **Decision:** after the ranking, the top 4 non-fix steps of the balanced plan are applied two
  at a time with `apply` (6 calls, about 7 s in the background). A pair is kept when its damage
  or toughness beats what the two singles would compound to ((1+a)(1+b)−1) by at least 5
  points: plain compounding isn't a synergy. At most two pairs show, in "Try them together", as
  "Better together", with the compounded figure for comparison and "Choose these two".
- **Seen on the golden builds:** 6 of 27 have a pair, such as a support with a notable that adds
  more hits (+75% and +79% alone, +232% together against +213% compounded).
- **Why not more:** pairs of the top 4 cover the likely interactions at a fraction of the cost
  of 25+ calls; the panel already lets a player try any combination. Tests: `tests/ranking.test.mjs`.

### D30 · AI advice explains the ranked steps; new suggestions are opt-in

- **Decision:** "Ask for advice" now sends the model Path of Building's ranked steps (numbered,
  each with its measured gain) and the check-up findings, and asks it to pick the steps that
  answer the question, in the order to do them, with a reason for each. The answer shows as an
  ordered list linking to those steps. Every number the player sees was measured by PoB.
- **Opt-in:** "Also suggest changes Path of Building didn't rank" adds the options lists
  (notables, keystones, supports) to the prompt and allows up to 3 new steps, each measured
  with `whatif` as before. With nothing ranked, suggestions are always on.
- **Ask waits for the ranking** ("Waiting for the ranking…"), so the model sees every step.
- **Why:** this is D2's "rank first, then explain". The ranking already covers what the AI used
  to propose, and free models explain better than they choose. The prompt is shorter without
  the option lists. Tests: `tests/advice.test.mjs`.

### D29 · A guide's stage is picked by the player

- **Decision:** when a target has more than one passive tree, the Target page shows "This guide
  has N stages" with a list of PoB's loadouts (or tree titles when there are none). Choosing one
  runs host.lua's `choose_stage`, which makes that loadout or tree active the way PoB's own
  loadout menu does (`SetActiveLoadout`, or `SetActiveSpec`), recalculates, exports the code
  and restores the build. The target then reopens with that code, like a paste.
- **Default:** whatever the guide's author left active. We don't guess a stage from tree titles,
  which are free text; the label asks the player to pick the one nearest their level.
- **Checked:** `ref:imports` builds a two-stage guide from a golden build, picks the early
  stage, and checks it has less life and that the guide in the engine is unchanged.

### D28 · Export to the in-game Build Planner, without passives

- **Decision:** the Target page offers "Download for the Build Planner": a `.build` file in
  GGG's documented Build object (developer docs, "Build Planner (PoE2 only)", version 1). It
  carries the name, ascendancy (`internalId`), skills with supports by gem id, and gear: uniques
  by `unique_name`, rares as `additional_text` with the base and mods. host.lua's
  `planner_build` writes it from PoB's own data.
- **Why no passives:** the format names passives by GGG's PassiveSkills ids (`strength89`),
  which PoB's tree data doesn't carry. Guessing them would break our permitted-sources rule.
  The page says so and points to the Passive tree page.
- **Revisit:** if PoB's tree export gains those ids, or GGG changes the format at 1.0.

### D27 · Trade links search the base type, not the mods

- **Decision:** a gear step's "Find on trade" opens the official trade site searching for the
  item's base type (or a unique by name), online sellers, cheapest first, in a league the player
  types (kept in the browser; default "Standard"). The mods are listed in the step for the player
  to add as filters. Built in `data/trade.ts` as `trade2/search/poe2/<league>?q=<query>`.
- **Why not the mods:** the trade site's stat ids aren't documented by GGG, and the site sits
  behind a bot check we don't get around, so we can't verify them. Our rules allow links to the
  trade site, not reverse-engineered data. Revisit if GGG documents the trade search.
- **Needs checking by a person:** that the link opens a filled-in search, and the 1.0 league's
  name at launch. Changing the default league is one line in `data/trade.ts`.

### D26 · Steps apply together and export as a PoB code

- **Decision:** host.lua's `apply` applies chosen steps to the build as PoB's own tabs would
  (`AllocNode` with its path, a support added to the skill's group, an item equipped, a mod line
  added for a resistance fix), recalculates with PoB's normal rebuild, exports the PoB code, then
  reloads the build as it was loaded. A change that can't be applied (an unknown gem, a sixth
  support, an item that doesn't fit) is reported in `skipped` with PoB's reason, and the rest
  still apply. Ranked steps and measured AI gem and passive steps carry their `change`.
- **The plan** gets "Try them together" (DESIGN.md): every step chosen by default, one combined
  measurement, and "Copy PoB code with these changes". Combined numbers are measured, never summed.
- **Why:** players keep using PoB, so we hand the plan back to it instead of building editors
  (the plan's X1). `ref:imports` checks that one applied step equals its ranked measurement,
  that the exported code reloads with the combined numbers, and that the build is unchanged.

### D25 · The example is real builds, not scripted data

- **Decision:** "Try the example" (and `#/…?example=1` links) loads two bundled PoB codes,
  `apps/web/public/examples/character.txt` and `target.txt`, through the engine like a paste. They
  are corpus builds 09 (Titan, Molten Blast) and 10 (Warbringer), with item titles renamed
  "Example Item". Builds carry `example: true`, which only changes labels ("Example builds").
  The scripted `data/example.ts` and every scripted-plan branch (`planAvailable`, `j.diff`) are gone.
- **Why:** principle 1. The first thing a new player saw was made-up numbers. Now the example
  shows real ranking, the check-up and the target comparison, and it tests the real path.
- **Cost:** the example waits for the engine (about 4 s on first boot). `ref:imports` checks
  that both codes load, so a PoB2 update that breaks them fails CI. If one breaks, regenerate
  it from the corpus (see D25's builds) with `CompressionStream`/`deflateSync` and base64url.

### D24 · The character check-up uses only PoB's own conditions

- **Decision:** "Things to fix" adds a check-up for mistakes no single upgrade fixes. host.lua's
  `checkup` reports, read-only:
  - unmet Strength, Dexterity or Intelligence requirements, and what sets them (PoB's sidebar
    warning, with PoB's `Req*Item` source);
  - Spirit or Mana reserved beyond the pool, or no unreserved Life;
  - skills a single use of which costs more than the pool (PoB's cost warning lists);
  - moving slower than normal (`EffectiveMovementSpeedMod` below 1);
  - skill gems 3 or more levels below what the character's level allows (PoB's own "character
    level" gem level, from the gem's level requirements).

  The app words them (`checkupProblem` in `data/fromEngine.ts`). Urgent ones also show at the top
  of the plan, because the ranked numbers assume they're fine.
- **Rejected for now:** mana sustain (cost per second against regeneration) and "low life for
  your level". On the 27-build corpus they fired on nearly every build, because flasks, leech and
  real gear aren't modelled. Benchmarks we'd have to invent break principle 1. Unspent passive
  points can't be known from a code (quest points depend on progress).
- **Why:** new players can't see these in PoB, and they matter more than a +5% step.

### D23 · The plan is ranked by PoB, without an AI key

- **Decision:** a real character's plan leads with "Your next steps": changes PoB measured on the
  character one at a time, best first. host.lua's `rank` measures one kind per call:
  - **fixes:** for each fire, cold or lightning resistance below the cap, the rare with fewest mods
    gets +30% (or the gap, if smaller) added, each fix on a different piece;
  - **gems:** every support that fits the main skill. A full skill swaps out the support that adds
    least. Lineage supports and families already on the skill are left out;
  - **passives:** unallocated notables and keystones within 8 points, plus the target's own
    passives within 20;
  - **gear:** the target's exact items, slot by slot, where PoB's slot rules allow them.

  The page picks from these: fixes first, then the best for the player's goal (both, more damage,
  harder to kill). It shows at most three of a kind and eight in all, keeps the best support of a
  family, and drops anything under 1% on the goal's own number. Passives beyond three points count
  per point. A minion build's damage is its minion's (PoB's `Minion` output). Damage isn't ranked
  when PoB can't name the main skill or the build does under 10 DPS, where percentages mean nothing. Ranking starts when a character (and its target) loads; it takes a few seconds and
  isn't saved. Step ids are stable, so "done" survives a reload. AI steps follow the ranked ones.
  The comparison with the target ("Everything your target has") stays below. Codex's "Find your
  next passive" box, which measured three passives, is replaced.
- **Why:** this is D13's MVP core and D2 ("rank first, then explain"). A player gets measured steps
  in seconds without an AI key, and the start page's promise ("what to change first") holds for
  real characters, not just the example.
- **Not measured:** combinations. Each step is measured alone on the unchanged character; the
  sandbox (D4) will measure them together.
- **Revisit when:** players want more candidates (jewels, gem levels and quality, crafted mods), or
  a budget (P4).

## 2026-12-05 (night): launch-day readiness

### D22 · Say when a build is newer than our PoB

- **Decision:** when a pasted build has things the pinned PoB version doesn't know (an equipped
  item on an unknown base, an unrecognised gem, passive ids missing from the tree), say so above
  the numbers, naming them, and flag it in the journey header ("Not all in PoB yet"). host.lua's
  `missing()` compares the loaded XML with what PoB kept; it reports only what counts toward the
  numbers (the active item set without weapon swap, jewels on the active tree, gems, passives). An
  ambiguous gem name (hand-written builds without gem ids) isn't newer content and isn't listed. A
  newer passive tree is still refused with its own message (`POETOOL_UNSUPPORTED_TREE`).
- **Why:** PoB drops these without an error, so the build opens with numbers that silently leave
  them out, which breaks principle 1 (never show an estimate as if it were exact). This happens
  for a day after every game patch, 1.0 included, until PoB releases its update (principle 5).
- **Revisit when:** players want the affected numbers marked one by one rather than a note.

## 2026-12-05 (evening): owner's answers on AI and analytics

### D20 · OpenRouter only; keys kept until the tab closes

- **Decision:** remove OpenCode Go. OpenRouter is the only AI provider, and `connect-src` allows only
  this site and `https://openrouter.ai`. A player's key is kept in the tab's `sessionStorage`: a
  reload keeps it, closing the tab clears it. Model preferences stay on the device; keys never do.
- **Why:** OpenCode's API refuses browser requests (D17), and the owner chose removal over waiting
  or a relay, which would put players' keys through our server (D16). Tab memory alone made
  players reconnect after every reload, and each "Connect with OpenRouter" made another capped key.
- **Supersedes:** D17 (OpenCode Go, and tab-memory keys).
- **Revisit when:** players ask for another provider; it must accept browser requests with the
  player's own key.

### D21 · Cloudflare's analytics script stays blocked

- **Decision:** leave Cloudflare Web Analytics as it is. Cloudflare injects its beacon, the
  Content-Security-Policy blocks it, and nothing is sent; each page logs one console error.
- **Why:** the owner's call (5 Dec): harmless, and allowing it would add telemetry, which the
  project promises not to have.
- **Revisit when:** the console error confuses a feedback report; turn Web Analytics off for
  `poe2.ritzcar.dev` in the Cloudflare dashboard (an owner setting).

## 2026-12-05 (evening): tree art and hover details

### D19 · Hover details are PoB's own tooltips

- **Decision:** what a player sees on hover (passives on the tree, gear cards, gems) is the tooltip
  desktop PoB builds for the same thing, by the same functions (`PassiveTreeView:AddNodeTooltip`,
  `ItemsTab:AddItemTooltip` for the hovered slot only, `GemTooltip.AddGemTooltip`), through
  host.lua's `tooltip`. Its stat differences come with it; they're PoB measuring on a copy, so
  the build doesn't change. We drop only desktop-only hints ("Tip: press Ctrl+D", "Hold Shift")
  and map PoB's colour codes to our tokens. No text is rewritten or summarised.
- **Why:** principle 1 (borrow the accuracy) and principle 3 (depth on demand): the screen leads
  with the plain answer, and the hover gives PoB's full detail for players who want it.
- **Not included:** item and gem pictures. PoB's tooltips are text; gem icons are PoB-only art.
- **Revisit when:** players find the stat-difference lists too long on hover; a shorter view would
  then be ours to design on top of the same lines, not a replacement for them.

## 2026-12-05 (later): Codex's work and its review

Codex worked on the project while Claude was out of usage (pull requests #4–#6), and Claude
reviewed the work before merging. D17 was made at the owner's request; D18 records the audit's
working decisions, which the owner hasn't reviewed yet.

### D17 · OpenCode Go as a second AI provider (hidden for now)

- **Decision:** offer OpenCode Go alongside OpenRouter, at the owner's request. Each provider has
  its own key and model. Keys stay in tab memory (reloading or closing the tab clears them) and go
  only to their own provider over HTTPS. Only the provider and model preferences are saved.
- **Review finding (5 Dec):** OpenCode's inference API doesn't answer browser preflight requests:
  `OPTIONS` on its chat endpoints returns 404, and its allowed headers don't include the
  `x-opencode-session` header it requires. A browser can list Go models but can't ask a question.
  The option is hidden (`ENABLED_PROVIDERS` in `apps/web/src/ai/openrouter.ts`) and
  `https://opencode.ai` is out of `connect-src`, until OpenCode accepts browser requests or the
  owner picks another route. A relay through our own Worker would put players' keys through our
  server, which D16 rules out.
- **Supersedes:** D16's remembered keys and its OpenRouter-only rule. D8's single AI provider.
- **Revisit when:** a preflight to `https://opencode.ai/inference/go/v1/chat/completions` returns
  2xx with `Access-Control-Allow-Origin`, and allows the `authorization`, `content-type` and
  `x-opencode-session` headers.

### D18 · Decisions from the December audit

Recorded by Codex during its audit ([earlier audit](history.md)); the owner hasn't reviewed them yet.

- **Exact numbers:** keep pinned PoB2, and check three boundaries: native parity, the typed
  summary, and what players see. CI fails if parity compares nothing or misses a build.
- **Plans:** a real build's stats always come from the imported build. Each candidate change is
  measured alone, against that build; ticking a step records progress and doesn't add its
  effects (summing separate measurements is wrong for caps, shared paths and competing gear).
  The example is two real bundled builds (`public/examples/`), calculated like any paste (D25).
- **Next step without AI:** rank reachable notables within a chosen point budget by one goal
  (damage or toughness), measured by `whatif`. AI explains and picks; it doesn't replace this.
- **Saved builds:** profiles (character and target codes) live in IndexedDB. Saved codes are
  kept when a restore fails, with a retry, rather than dropped.
- **Patch safety:** a build whose tree version the pinned PoB2 doesn't know is refused with a
  clear message, leaving the open build intact. A daily workflow reports a newer stable PoB2
  release; updating the pin and deploying stay with the owner.
- **Discovery:** links and pasted codes for now. Economy data only from documented public
  sources, with league and freshness shown.

## 2026-12-05: direction review

Approved by the project owner after [the vision review](https://github.com/vibinintheritzcar/PoETool/blob/4b4c87fa05a8c2194a790a82cb9d68ba40af0dab/docs/vision-review.md), which has the full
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
  - [Original milestone plan](https://github.com/vibinintheritzcar/PoETool/blob/4b4c87fa05a8c2194a790a82cb9d68ba40af0dab/MILESTONES.md): the plan at the time. The current plan is [plan.md](plan.md).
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
