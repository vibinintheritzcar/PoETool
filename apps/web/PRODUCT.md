# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary:** players who are new to Path of Exile 2. They may never have opened Path of
  Building and may not know game terms such as ascendancy, support gem, spirit or keystone.
  Their job: understand their own character, pick a build to follow, and know what to upgrade next.
- **Two situations:** quick look-ups while playing (alt-tabbed or on a second monitor), and
  longer planning sessions between play. The key answer on any screen must be readable at a
  glance, with the depth one step away.
- **First users:** the owner's guildmates, from the PoE 2 1.0 launch (11 December 2026), and the
  main source of early feedback. The site and repository are public.

## Product Purpose

PoB-accurate numbers in an app a new player can open, understand and act on: "here's your
character, here's the build you want, here's exactly what to upgrade next." Success is a new
player going from "I don't know why I keep dying" to a concrete next step without having
to learn PoB.

## Positioning

POETool runs Path of Building PoE2's own calculation engine in the browser, with results
verified identical to desktop PoB2. It wraps that engine in plain-language explanations and a
guided "compare with a target build, then upgrade" journey, which PoB doesn't offer.

## Operating Context

- Live at https://poe2.ritzcar.dev. Nothing to install and no account.
- Builds arrive as pasted PoB codes, from PoB desktop or guide sites. Account import isn't possible
  for now, because GGG isn't accepting new OAuth applications. Many new players won't have PoB
  desktop, so getting a code must be explained simply.
- AI advice uses the player's own OpenRouter account, with free models selected by default.
  The player's question and build summary go to OpenRouter only when they ask. (OpenCode Go is
  built in but hidden until its API accepts browser requests: decision D17.)
- Upgrades will lead to the official PoE 2 trade site, by links only (planned), and to the
  in-game Build Planner via a downloadable `.build` file (planned).
- PoE 2 patches change the game often. POETool updates on the same day PoB2 does.
- Workspace with panels plus an optional guided mode (decided in planning).

## Capabilities and Constraints

- **Main journey (v0.1):** open your character, see the build, compare it with a target build,
  see the real differences, and ask for AI advice. Each suggestion is measured by PoB.
- **Next (v0.2, the MVP):** ranked next steps measured by PoB with no AI needed; problems shown
  as confirmed, likely or potential; a sandbox to try changes on a copy and export a PoB code.
- **Later:** levelling stages and alternatives, a build library, prices and trade links, then
  passive tree, item and gem editors. Crafting simulator and desktop app (Tauri) after that.
- **Engine timing (M0, browser):** first boot 3–4 s; a build load plus full recalculation is
  about 0.4 s. A single "what if" takes 12–23 ms, so ranking about 85 changes takes 1–2 s.
  Loading, recalculating and "asking AI" states are a real part of the experience.
- **Desktop first**, still usable at tablet width. Phones get a read-only view later, if ever.
- **Data:** builds are saved only in the browser (plus file export); sharing uses PoB codes.
  There are no accounts or server-side user data.
- **English only** at first. Free, no ads, no telemetry by default.
- **Undecided:** the product name. "POETool" is a working name.

## Brand Commitments

- **Visual style (decided in planning):** a modern UI with game accents. Rarity colours,
  item frames and game icons are used only where they help recognition.
- **Not affiliated with Grinding Gear Games.** Never imitate GGG's or PoB's branding or logos.

## Evidence on Hand

- 27 synthetic golden builds, one per ascendancy (`tests/golden/builds/`). These are useful
  for real stats in designs, but they are not real players' builds.
- PoB2 game data and the passive tree catalogue (`apps/web/public/catalog/`).
- **None yet:** a logo, users, testimonials, ladder data or prices. Don't invent them.

## Product Principles

1. **Borrow the accuracy.** Numbers come from PoB2's engine and must match it exactly. Never
   show an estimate as if it were exact.
2. **Explain, don't just display.** Any number can be opened to show why it is what it is,
   in plain language.
3. **Answer first, depth on demand.** Each screen leads with the one thing the player came
   for. Everything else is one step away.
4. **Always a next step.** The player should leave every screen knowing what to do next.
5. **Patch day is a non-event.** Game updates must never strand the player.

## Accessibility & Inclusion

Keyboard-friendly (from the planning principles). No further standard has been set yet.
