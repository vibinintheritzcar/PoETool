# Exile Companion: notes for agents

Read this first. Claude and Codex both work in this repo, so keep it current in every PR.

## What this is
A Path of Exile 2 companion for the owner's guild, at https://poe2.ritzcar.dev. One web app with
three tabs that share one character and one AI chat:

- **Loot:** "keep, sell, salvage, or an upgrade for me?" from Ctrl+C item text or a screenshot.
- **Build:** follow a guide's PoB code step by step against your own character.
- **Tonight:** a session plan from current prices and your character.
- **Ask anything:** a chat on every tab that looks things up (wiki, prices, items).

A Windows overlay (Tauri, clipboard hotkey) comes last and reuses the Loot view.

This project was restarted on 2026-12-09. The old PoB-in-the-browser toolbox is archived at the
tag `v0-archive` and the branch `archive/poetool-v0`. Don't bring its parts back without the
owner's say-so.

## Rules
- **Ship one part at a time** (docs/decisions.md, D2). The next part starts only once guildmates
  use the current one. Don't build ahead.
- **Simple for players:** no forms. Players type a sentence, paste, or drop a screenshot.
- **Bring your own key:** players connect their own OpenRouter account. The browser calls
  OpenRouter directly. The Worker never sees or stores a key. Don't add a server-side AI key.
- **No accounts, no player data on the server.** Characters and chats stay in the browser.
- **Data sources:** only those in [docs/data-sources.md](docs/data-sources.md).
- **One PR per topic,** each based on `main`. No stacked PRs.
- **Record direction changes** in [docs/decisions.md](docs/decisions.md) after the owner decides,
  not before.

## Layout
| Path | What |
|---|---|
| `src/` | The React app (Vite, TypeScript, plain CSS) |
| `worker/index.ts` | Worker for `/api/*` only (health now; poe.ninja and wiki proxy next) |
| `tests/` | `node --test` unit tests, written in TypeScript |
| `wrangler.jsonc` | Cloudflare config: Worker `poetool`, domain poe2.ritzcar.dev |
| `tools/deploy/` | Pinned wrangler for CI. PR previews use the base branch's copy |
| `.github/workflows/` | `ci.yml` (tests, build, PR preview), `deploy.yml` (main → live) |

## Commands
```
pnpm install
pnpm dev          # app at http://localhost:5173
pnpm test
pnpm build        # typecheck + build into dist/
pnpm worker:dev   # build, then run the Worker and app together with wrangler
```

## Status
- M0 Restart: this scaffold. The page shows the three parts and what comes first.
- Next, M1: Loot + Ask (OpenRouter connect, character card, item paste and screenshots, prices,
  trade links, wiki chat). See docs/decisions.md.
