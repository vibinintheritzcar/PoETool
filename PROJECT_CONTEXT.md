# POETool project brief

POETool is a PoE2 helper built around the player's own character (D40). Its first
job is to answer “what should I change next?”: paste a character, read the most
important issue and a measured recommendation, make a change in the game or Path
of Building, then refresh the character to see what improved. A guide target and
the AI chat are optional. Next come tools that use the character or PoB2's game
data: an item checker, a map mod check, a crafting helper and a levelling guide.
The freeze is lifted (D42); fixes from the guild test come first.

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

New players are the primary audience. Keep the first screen short, bring details
forward when they support a decision and keep an action near each result. The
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
