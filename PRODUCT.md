# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Members of the owner's Path of Exile 2 guild, playing on Windows PCs. They use it in four situations,
all confirmed by the owner:
- on a second monitor beside the game, glancing at it between maps;
- alt-tabbing out of a full-screen game, then straight back in;
- on a phone or tablet next to the PC;
- planning away from the game, reading a build or a session plan.

The job each time is a quick decision: what to do with an item, what to take next in a build, what to
run tonight, or the answer to a game question.

## Product Purpose
One place instead of several sites (price checks, build guides, the wiki, farming advice), with an
AI that knows the player's character and helps decide what to do right now. Success is guildmates
coming back to it on their own, instead of switching between poe.ninja, maxroll and the wiki.

## Positioning
It answers the player's own question for their own character, in one step: paste an item, a PoB code
or a sentence, and get a decision, with real prices and the wiki behind it. It's for a guild, not
the public: no accounts, and each player brings their own AI key.

## Operating Context
- Input is what players already have: Ctrl+C item text from the game, PoB codes or pobb.in links,
  screenshots, a typed sentence. No forms.
- Three tabs share one character card and one chat: Loot, Build, Tonight, plus Ask anything.
- A Windows overlay shows a compact Loot view next to the cursor in game (`#/overlay`), on a hotkey.
- Players connect their own OpenRouter account; the browser calls the AI directly.
- Game data: RePoE, a weekly wiki snapshot, poe.ninja prices (last league between leagues), PoB tree
  data. Item and gem tooltips mirror the game's own tooltips.

## Capabilities and Constraints
- Vite, React, TypeScript, plain CSS; a Cloudflare Worker serves `/api/*` only.
- Characters, chats, keys and plans stay in the browser. No accounts, no player data on the server.
- Ship one part at a time; new parts wait for guild use (docs/decisions.md).
- Data sources only from docs/data-sources.md. Art comes from the game's CDN through the Worker.

## Brand Commitments
- Name: "Exile Companion" is a working name, not final.
- Voice: plain, short sentences; no jargon beyond the game's own terms.
- Positioning relative to the game and to other overlays was left to the designer: take it from
  in-game overlays for similar games.

## Evidence on Hand
- Real item samples in `src/items/samples.ts`; one real pobb.in build (`dArRc64TCxWo`).
- No testimonials, usage numbers or guild feedback yet; don't invent them.

## Product Principles
1. A decision in one step: paste, read the answer, get back to the game.
2. No forms: a sentence, a paste or a screenshot is always enough.
3. The player's own character first; general advice second.
4. Honest data: say where prices come from and when they're last league.
5. The player owns everything: their key, their character, their chats.
