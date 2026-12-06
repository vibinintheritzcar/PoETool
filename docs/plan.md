# Release plan and handoff

The goal is a player who can paste a character, understand a useful upgrade
within one minute and return with a refreshed build. The guild test starts on
9 December. There is no freeze; the direction is D43.

## Direction: a toolbox with an AI assistant (D43)

POETool is a toolbox of separate tools for every PoE2 player, plus an AI assistant that
helps with anything and uses the tools for its numbers. No freeze: what to build next
comes from the guild's requests after 1.0 week. Backlog, in no fixed order: item checker
(paste an item from the game), map mod check, crafting helper, levelling guide, the
toolkit home page, and letting the AI call tools. Item pictures come from RePoE (D41).

**Site structure (D44):** a top header, one current character in it, tools grouped by
activity (Build, Items, Maps & farming, Levelling), Tree/Gear/Skills as tabs of one
Character tool, a planner that opens on upgrades with the target optional, and the chat
beside every page. The goal is to ship the backlog tools before 1.0 on 11 December.

**Next steps:** revise the hub spec and mock it up for approval; build the structure in
one PR from `main`; then the new tools, and design how the AI calls tools (decide it in
docs/decisions.md first).

## Current review

[PR #34](https://github.com/vibinintheritzcar/PoETool/pull/34) (Codex) covers an empty
first visit, optional walkthrough and Settings replay, simpler plan, safe target
replacement, calculation context, profile backup, refresh comparisons and
credential hardening. The active character must survive an invalid or unsupported paste.

Claude's review follow-up (branch `polish-after-codex`, on top of #34, #35 and #33):

- **The example is back on the import page** ("No code yet? Try the example"). It opens
  in the same tab as a practice view that never saves, with **Back to my build** to leave.
  A new player with no code could otherwise only reach it through the first-visit walkthrough.
- **The plan always shows the best measured upgrade**, under an urgent check-up finding
  ("Fix this first" → "Then your best upgrade"). Before, an urgent finding hid every ranked step.
  The rest are under "N more upgrades · ranked for …".
- The character page opens its check-up when a finding is urgent, so the verdict and the list agree.
- Each page opens at its top on phones (the `.main` scroller kept the last page's position).
- The fan-project notice (not affiliated with or endorsed by GGG) is visible on the import page
  and in Settings. It was missing from the site. The tab title no longer says "Engine spike".
- Profile backup and the refresh comparison were added during the D33 freeze. They stay for
  now; the owner decides whether they count as fixes.

The branch also separates CI builds from publishing, pins dependencies, scans
for secrets and sets import limits. Previews stay on the `poetool` Worker with the existing
token (D35), so nothing new needs setting up; the first preview link appears on the PR after
this one, because the preview job uses the base branch's publishing tool. GitHub returned HTTP 403 for
administrative changes: the owner can still protect main and enable
alerts and private reporting.

## Site structure (D44, branch `restructure`)

- **Header, not rail:** brand and Guild test badge, Home, tool groups, the current character
  (switch, copy code, open another), Ask AI and Settings. On phones the groups move into a menu.
- **Tools by activity:** `apps/web/src/app/tools.ts`. Build has Character (tabs: Overview, Passive
  tree, Gear, Skills) and Planner (tabs: Upgrades, Compare with a target). Items, Maps & farming
  and Levelling appear once a tool lands in them. Items has the item checker (`#/items`) and the crafting helper (`#/craft`). Maps & farming has the map check (`#/maps`).
- **Home** leads with the current character (top issue, next upgrade, Resume the planner), then
  the tools. With no character it is the paste box and the example. `#/start?new=1` opens another build.
- **Ask AI** lives in the header; the floating chat button is gone.
- **Map check:** paste a waystone; PoB measures each mod alone and together (toughness, damage,
  resistances, the biggest hit of each type, life regeneration). The verdict is dangerous at a 40% fall in
  toughness or the biggest hit, harder from 15%. Speed, ground effects, poison and the like are notes.
  Curses are measured at the curse's lowest level, and the page says so.
- **Crafting helper:** pick an equipped piece or paste one; it shows prefixes and suffixes used and
  the modifiers each free slot could take, ranked by what PoB measures on the character (best tier
  for the item level, middle roll). No odds: PoB's data has no real spawn weights.
- **Next:** how Ask AI uses the tools (D45, the owner's call), then the levelling guide after launch,
  once the 1.0 campaign is known.

## AI chat and item cards (branch `ai-chat-items`, on top of `gemini-followup`)

- **Ask AI chat** on every page (D38): model picker in its header, follow-up questions, works with
  no character open for game questions. The plan's AI column now just opens it and lists the
  steps it added. The AI advice page is now **AI settings** and left the rail.
- **Low-cost models are back in the picker:** DeepSeek Flash (the new paid default), Muse Spark
  1.3 Contributor and Claude Haiku, all under a cent a question (D36).
- **Item cards** (D39): the gear page and gear steps show items as PoB's full tooltip, in the
  rarity's colours. No item pictures yet: that needs the owner to pick a data source.

## AI models, wider plan, Gemini audit (branch `gemini-followup`)

- **Free models:** a 429 on a free model was shown as "you've used your 50 a day" even when the
  provider was busy for everyone. The message now says whose limit it was. Free models all think
  before answering and used up the reply budget, so `openrouter/free` returned nothing; they now
  get room to think and one retry. The picker shows a recommended handful plus the player's own
  choices from a checklist on the AI page, each with its last result on this device (D36).
  `node tools/ai/models.mjs` and the manual "Check which free AI models answer" workflow list
  and probe OpenRouter's free models; it needs the `OPENROUTER_API_KEY` repository secret.
- **General questions:** the AI also answers farming, crafting and buying questions, labelled as
  unchecked by PoB (D37). The ask panel has a model picker and two new quick questions.
- **Plan on desktop (≥1180 px):** two columns. The upgrade list on the left; AI advice, compare
  builds and the full difference on the right, open by default.
- **Gemini's audit** is triaged in [docs/audits/gemini-2026-12-05](audits/gemini-2026-12-05/README.md):
  what was already fixed, fixed here, won't fix, and deferred by D33.

## Guild test (D42)

**Who and when:** 3–5 guildmates, link shared on 9 December 2026 at https://poe2.ritzcar.dev
(production; a merge deploys). The owner is a newer guild member, so the invite comes from them
personally; no announcement is drafted.

**What they test:** free play with their own characters (PoB code or poe.ninja import): the
character → target → plan journey, the Ask AI chat, gear and item cards, the tree and skills.
Desktop first; phone reports are fixed when they come in. AI is optional and the site must say
so: everything else works without an OpenRouter account.

### Before the link goes out (go/no-go)

- [ ] Merge #43, then #44 (it retargets to main; merge main into it first for #45's README and
  feedback changes), and #45.
- [ ] Parity 100% and CI green on main.
- [x] Automated sweep of every page and feature passes with no console errors (see below).
- [x] A small "Guild test" badge by the logo, linking to the feedback page.
- [x] Feedback page: remove Discord; offer the GitHub issue links and a built-in form that needs
  no account (a Cloudflare Worker files the report as a GitHub issue).
- [ ] Owner: create the form's GitHub token and add it to the Worker ([deploy.md](deploy.md#the-feedback-forms-github-token)).
- [x] Say on the AI chat and AI settings that AI is optional.
- [ ] Enable "Allow GitHub Actions to create and approve pull requests" so the PoB2 and picture
  watchers can open PRs.

### During the test

- **Reports** arrive as GitHub issues. Claude (or Codex) checks them when the owner asks, fixes
  each on a branch and opens a PR with a preview; the owner merges.
- **A broken deploy:** roll back to the last good version first ([deploy.md](deploy.md)), then fix
  on a branch.
- **PoB2 1.0 on 11 December:** merge the watcher's PR the same day once parity passes, and tell
  testers to paste their characters again.

### Automated testing

- **Playwright in CI** on each PR: the sweep (every golden build on every page), the journey on a
  phone-sized screen, and `tools/browser/features.mjs` (badge, feedback form, item cards, AI chat
  with stubbed OpenRouter), with screenshots attached.
- **Post-deploy smoke test** (`tools/browser/smoke.mjs`, in deploy.yml) after each merge: production loads, the engine starts, a build
  imports, the plan renders.
- **Built-in browser walkthrough** by Claude, like a player, with about 10 characters picked by
  hand from poe.ninja's public builds (no scraping, D41). Their codes stay in a gitignored local
  folder, never committed. For real AI answers, the owner pastes a free OpenRouter key into the
  site in the browser pane themselves; keys never pass through chat.
- **Computer use against desktop PoB2:** open the same characters in desktop PoB2 on the owner's
  PC and compare the headline numbers with the site.

## Patch readiness

Follow [updating PoB2](deploy.md#updating-pob2) after a new upstream stable release.
An unsupported tree should leave the previous build and profile usable. Verify a
fresh real character, the current official trade league and the live deployment.
