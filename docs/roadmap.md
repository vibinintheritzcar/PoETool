# Roadmap after the first guild feedback (agreed 2026-12-11)

The owner and Claude went through every open idea, gap and bug on 2026-12-11 and agreed this list
(D15). One PR per item, each based on `main`. Tick items off here in the PR that finishes them.

## In order

1. ✅ **Passive route and level slider (Tree tab).** Beside the player's tree, the guide's tree at any
   level: only the points the guide has by then, coloured have / next / later.
   - Maxroll guides keep the author's order (the planner's history); use it.
   - PoB and pobb.in guides have no order. The app works out the shortest paths itself (exact);
     the AI, with the player's key, only decides which notable or keystone to head for first,
     looking at the build's skill and at how maxroll guides for the same ascendancy order their
     points. Cached per guide. With no key: nearest first, labelled as a suggestion.
2. ✅ **Screenshot hotkey (overlay)** (overlay 0.4.0, D18). A hotkey captures the screen the game is on (Windows Graphics
   Capture, so exclusive fullscreen isn't black), shrinks it, and opens the companion chat with the
   picture attached. It goes straight to OpenRouter with the player's key, never our server. Needs a
   model that reads pictures; say so when the chosen one can't. Reading the screen is passive; the
   overlay never acts in the game for the player.
3. **Data job for the 1.0 launch.** Game data and the tree every 6 hours from 2026-12-11 to
   2026-12-18, then daily. The wiki snapshot daily. A run that finds an open data PR updates it
   rather than opening another. The owner turns on "Allow GitHub Actions to create and approve pull
   requests" (docs/deploy.md); data PRs still need the owner's merge.
4. ~~**Maxroll variants.**~~ **Done (2026-12-11).** Planners that keep alternative builds side by
   side show a Version switch above the stages, not extra stages. The level picks the stage within
   the chosen version. Default: the version the guide's title matches, else the first.
   - Built differently from the first description: "Shield Wall Swap" and "Shield Wall Campaign" turned out
     to be steps, not alternatives. The guide says to swap to Shield Wall at level 22, and maxroll's
     page calls every profile a "build variant". They stay stages, with levels fixed so they
     climb (Level 1-22, the swap at 22, the campaign after). The Version switch is for real
     alternatives: that guide's two endgame trees (Thrillsteel / Constricting Command), and
     neighbouring profiles such as Witch Hunter / Gemling Legionnaire. See D12.
5. ✅ **Level-up nudge and auto-ask** (overlay 0.5.0, D19; the optional screenshot with the
   auto-ask isn't built). When the level changes: "2 new points: take X, Y", in the app and the overlay.
   The overlay reads the game's `Client.txt` for level-ups (only the new lines, a few times a
   second at most; nothing leaves the PC). Simple setup: it finds the file in the usual Steam and
   standalone folders and asks only if it can't.
   When a level-up crosses a point where the guide changes direction (a new stage, a keystone, a gem
   swap), the overlay says so and, if the player turned it on, asks the chat what to change, with
   the character, guide and tree (optionally a screenshot).
6. **Gear at your stage.** Each guide stage's key items and stats with poe.ninja prices and trade links.
7. **Share my build link.** Tree, guide and stage, character card and gear, all inside the link
   (like pobb.in). Nothing stored on our server.
8. **Video thumbnail.** When a maxroll guide page links a YouTube video, show its picture on the
   Build tab; a click opens YouTube. No embedded player.

## Alongside (parallel sessions where the files don't overlap)
- **Chat models:** run the same questions through every model in the picker with the owner's key and
  drop the ones that skip the tools.
- **Real multi-stage PoB guides:** load 3-4 popular ones and fix how stages pair up (after item 4,
  which touches the same stage logic).
- **Plan tab with a real model** (only stubbed replies so far).
- ~~**Jewel radius effects** in the tree totals.~~ Done (D16): totals, compare, the chat, and a ring on the canvas.
- ~~**Mod tiers and roll ranges** on pasted items (RePoE `mods.json`, loaded on demand).~~ Done (D17): plain
  Ctrl+C pastes show "T2 · 40–49" after each mod the data can pin down.
- **SmartScreen note:** the overlay stays unsigned; the download link explains the blue
  "Windows protected your PC" warning and how to continue.
- **Phone check:** the owner tries the Tree tab on a real phone (pan, pinch, tap to allocate, refund).

## Later, as a trial
- **Spotting good drops on screen:** the overlay checks the screen locally every second or two for
  the player's loot filter top-tier colours and screenshots only on a hit (set up per filter; may
  miss or misfire). Only after guildmates have used the rest. Hovering the item and pressing the
  item hotkey stays the exact way.

## Not now
- Importing characters from a PoE account (GGG OAuth) and a Discord bot: the owner said no for now.
- Code-signing the overlay.
- Mobalytics and poe.ninja builds: blocked (D12).
