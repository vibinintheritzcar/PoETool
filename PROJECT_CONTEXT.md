# POETool project brief

POETool is a toolbox for every PoE2 player, new and experienced, with an AI
assistant that helps with anything (builds, farming, trading, crafting, mapping)
and can use the tools to answer (D43). Each tool is useful on its own. Today's
tools centre on a character: paste it and the planner ranks measured upgrades,
alongside the tree, gear and skills pages. More tools come from what the guild
asks for (backlog: item checker, map mod check, crafting helper, levelling guide).
No freeze; build freely.

## Product boundaries

- **poe.ninja** helps players discover builds and copy character snapshots.
- **POETool** diagnoses the player's build and ranks a bounded list of upgrades
  using Path of Building's calculations. The app should explain the trade-offs
  and help players complete the first action. Its other tools also measure with
  PoB or use PoB2's game data; questions that need neither go to the AI chat.
- **Data:** pasted PoB codes, PoB2's game data, game data and art exported from the
  game files (D41), GGG's documented APIs, links to the trade site, and OpenRouter
  with the player's key. No scraping, trade automation or reading the running game.
- **Path of Building and the game** are where players edit or apply changes.
  POETool hands back PoB codes, official trade links and supported in-game exports.
- The site is free and local-first, with no account requirement or telemetry.
  Builds and profiles stay in browser storage. Players opt into sending a summary
  to OpenRouter when they ask for AI advice.

All players are the audience (D43). Use plain language by default and put depth
one click away, so new players aren't lost and experienced ones aren't slowed down.
Keep an action near each result. The
product milestone is an understood next upgrade within one minute of paste,
followed by a successful return after the change.

## Where things live

| Topic | Source |
| --- | --- |
| Current work and release gates | [Release plan](docs/plan.md) |
| Working rules and development commands | [AGENTS.md](AGENTS.md) |
| Architecture and direction decisions | [Decision log](docs/decisions.md) |
| Deployment, credentials and rollback | [Deploy runbook](docs/deploy.md) |
| Visual and interaction design | [Design system](apps/web/DESIGN.md) |

The React app is in `apps/web`. The PoB2 WebAssembly bridge is in `packages/engine`
and runs in a dedicated browser worker. `pob2.version` and `pob2.commit` pin the
reference release. Cloudflare serves static assets from the production branch; the only
Worker code is the no-account feedback form (`worker/index.js`, D42).
