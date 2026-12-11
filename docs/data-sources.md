# Data sources

Use only these. Ask the owner before adding one.

| Source | Used for | How |
|---|---|---|
| [poe.ninja](https://poe.ninja/poe2) | Prices | Through the Worker (`/api/ninja`): `data/index-state` for leagues, `economy/exchange/current/overview` (14 categories) and `economy/stash/current/item/overview` (uniques, tablets) merged into one list per league, cached 15 minutes. Values are in Divine Orbs. Credit poe.ninja on screen |
| [PoE2 wiki](https://www.poe2wiki.net) | Mechanics, quests, unique item stats | **A weekly snapshot**, never live: `pnpm wiki` (`tools/data/build-wiki.mjs`) reads every article's wikitext and the unique items from the wiki's data tables (Cargo), one request a second with a User-Agent naming us, and writes `public/data/wiki/`. The app searches it in the browser; answers link back to the live page. Live calls don't work: the wiki's bot protection blocks Cloudflare Workers and challenges browsers (found 2026-12-10). If the snapshot script gets a bot-check page, run it from a home connection. Text is CC BY-NC-SA 3.0 |
| [OpenRouter](https://openrouter.ai) | The AI | Straight from the player's browser with their own key. The Worker is never involved |
| [RePoE PoE2 export](https://repoe-fork.github.io/poe2/) | Item bases, uniques, gems and skills, runes and soul cores, the glossary, mod tiers and roll ranges | `pnpm data` trims it into `public/data/` (committed). It has no version number, so files record the build date |
| RePoE-hosted game art | Item pictures, skill icons | Through the Worker (`/api/art/*`), WebP only from the 2D art folders, cached at the edge for 30 days. Players' browsers never contact RePoE. Art © Grinding Gear Games (see [NOTICE.md](NOTICE.md)) |
| Official trade site | Trade searches | **Links only.** We build trade2 search URLs and open them. We never call or scrape it |
| [PoE2DB](https://poe2db.tw/us/) | Loot's View mod pool link | **Links only.** The player's browser opens the pasted item's base-type page on click |
| Path of Building's PoE2 source | Jewel radius sizes only (D16) | Four constants copied into `src/tree/jewels.ts` (`RADIUS_SIZE`): PoB's radii times the game's jewel distance multiplier. Nothing is fetched. Check them on patch day if GGG changes radii |
| PoB codes, pobb.in | A player's or a guide's build | Decoded in the browser (base64 + zlib → XML), read only. pobb.in links are fetched through the Worker (`/api/pobb/<id>`, only the id goes into the URL, cached a day), because pobb.in sends no CORS headers |
| [maxroll.gg](https://maxroll.gg/poe2/build-guides) | A guide a player links (D12); the chat's build finder (D13) | Its list of build guides (`/api/maxroll/guides`, cached 6 hours) for the finder. Otherwise **only the planner or guide page the player linked or the chat picked**, through the Worker (`/api/maxroll/planner/<id>`, `/api/maxroll/guide/<slug>`; only the id or slug goes into the URL), cached a day. A guide page gives its title and planner ids; a planner (`planners.maxroll.gg/profiles/poe2/<id>`, the JSON maxroll's own pages load) gives the passives and gems, which the app turns into a PoB code. Links back to maxroll |
| [GGG's passive tree export](https://github.com/grindinggear/poe2-skilltree-export) | Passive node names, kinds, stats, links, positions and line arcs; the ascendancy trees and their patch diffs; node icons and frames on the Tree tab | Grinding Gear Games' own export, one release per patch (`1.0.0`, `0.5.5`, …). `pnpm data` runs `tools/data/build-tree.mjs`, which trims the newest release's `data.json` into `public/data/tree.json`, `ascendancies.json` and `tree-ids.json` (the game's own passive and ascendancy names, for build planner files: D20) (diffed against the last release of the previous patch), and `tools/data/build-tree-art.py` (Python 3 with Pillow), which cuts its WebP sprite sheets into two atlases and a map in `public/data/tree-art/` (committed, about 700 KB). Players' browsers only load our copy. The repository has no licence file; data and art © Grinding Gear Games (see [NOTICE.md](NOTICE.md)). Replaced Path of Building's tree data and texture sheets on 2026-12-11 (D10), when GGG published the 1.0 tree before PoB had it
| GitHub Issues API | Bug reports out (write only) | The Worker opens an issue for each "Report a bug" (`worker/report.ts`, D8) with a fine-grained token limited to this repo's issues. It reads nothing back but the new issue's number |
| Player screenshots | Filling the character, reading items | Sent from the browser to the player's own chosen OpenRouter model |

## Not allowed
- **Mobalytics pages.** They answer automated requests with a bot check; we don't get round bot
  checks (D12).
- **poe.ninja's builds data.** It comes from a "protected" API that isn't meant for other sites (D12).
- **poe2db scraping.** Ruled out in the old project, and still ruled out.
- **GGG account API.** Applications are closed (December 2026). Revisit if they reopen.
- **Reading game memory or automating input** in the overlay. It may only read the clipboard after
  the player presses one hotkey, one action per keypress, which is within GGG's rules for
  third-party tools.

The Worker sends a plain `User-Agent` naming the site (poe2.ritzcar.dev). It never includes any
player data.
