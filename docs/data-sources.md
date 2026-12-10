# Data sources

Use only these. Ask the owner before adding one.

| Source | Used for | How |
|---|---|---|
| [poe.ninja](https://poe.ninja/poe2) | Prices | Through the Worker (`/api/ninja`): `data/index-state` for leagues, `economy/exchange/current/overview` (14 categories) and `economy/stash/current/item/overview` (uniques, tablets) merged into one list per league, cached 15 minutes. Values are in Divine Orbs. Credit poe.ninja on screen |
| [PoE2 wiki](https://www.poe2wiki.net) | Mechanics, quests, uniques | Through the Worker (`/api/wiki`): MediaWiki search and TextExtracts plain text, cached 6 hours. Answers link back to the page. Text is CC BY-NC-SA |
| [OpenRouter](https://openrouter.ai) | The AI | Straight from the player's browser with their own key. The Worker is never involved |
| [RePoE PoE2 export](https://repoe-fork.github.io/poe2/) | Item bases, uniques, gems and skills, runes and soul cores, the glossary | `pnpm data` trims it into `public/data/` (committed). It has no version number, so files record the build date |
| RePoE-hosted game art | Item pictures, skill icons | Through the Worker (`/api/art/*`), WebP only from the 2D art folders, cached at the edge for 30 days. Players' browsers never contact RePoE. Art © Grinding Gear Games (see NOTICE.md) |
| Official trade site | Trade searches | **Links only.** We build trade2 search URLs and open them. We never call or scrape it |
| PoB codes, pobb.in | A player's or a guide's build | Decoded in the browser (base64 + zlib → XML), read only |
| Player screenshots | Filling the character, reading items | Sent from the browser to the player's own chosen OpenRouter model |

## Not allowed
- **poe2db scraping.** Ruled out in the old project, and still ruled out.
- **GGG account API.** Applications are closed (December 2026). Revisit if they reopen.
- **Reading game memory or automating input** in the overlay. It may only read the clipboard after
  the player presses one hotkey, one action per keypress, which is within GGG's rules for
  third-party tools.

The Worker sends a plain `User-Agent` naming the site (poe2.ritzcar.dev). It never includes any
player data.
