---
name: Exile Companion
description: A Path of Exile 2 guild companion where the game's own item tooltip carries every answer.
colors:
  gold: "#f5c542"
  gold-hover: "#ffd45c"
  gold-ink: "#1a1406"
  bg: "#0e0f13"
  panel: "#16171d"
  raise: "#1e2027"
  raise-hover: "#252832"
  sunk: "#0b0c0f"
  line: "#2a2c35"
  line-strong: "#3b3e4a"
  text: "#ece8df"
  muted: "#a19d95"
  faint: "#8e8a82"
  green: "#5fc27a"
  red: "#ec6a55"
  rarity-unique: "#c8763a"
  rarity-rare: "#e7c94b"
  rarity-magic: "#8888ff"
  rarity-normal: "#d4d0c8"
  verdict-keep: "#c9d4ff"
  verdict-salvage: "#e0915a"
  verdict-vendor: "#b9b4aa"
  tooltip-black: "#000000"
typography:
  display:
    fontFamily: "Oswald, Arial Narrow, sans-serif"
    fontSize: "clamp(44px, 5vw, 68px)"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Oswald, Arial Narrow, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.02em"
  nav:
    fontFamily: "Oswald, Arial Narrow, sans-serif"
    fontSize: "19px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "0.03em"
  pane-title:
    fontFamily: "Oswald, Arial Narrow, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "0.06em"
  title:
    fontFamily: "Barlow, Segoe UI, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.25
  body:
    fontFamily: "Barlow, Segoe UI, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "Barlow, Segoe UI, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Barlow, Segoe UI, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.08em"
  item-name:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.2
  mono:
    fontFamily: "Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "13px"
    lineHeight: 1.5
rounded:
  tooltip: "2px"
  tag: "4px"
  sm: "6px"
  md: "8px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "18px"
  lg: "20px"
  xl: "28px"
components:
  button:
    backgroundColor: "{colors.raise}"
    textColor: "{colors.text}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "40px"
  button-hover:
    backgroundColor: "{colors.raise-hover}"
  button-primary:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.gold-ink}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.gold-hover}"
  button-sm:
    height: "32px"
    padding: "0 12px"
  tab:
    textColor: "{colors.muted}"
    typography: "{typography.nav}"
    padding: "0 18px"
  tab-active:
    textColor: "{colors.gold}"
  pane:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.md}"
  pane-title:
    textColor: "{colors.muted}"
    typography: "{typography.pane-title}"
  field:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
    padding: "10px 12px"
  chip:
    backgroundColor: "{colors.raise}"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    padding: "7px 13px"
  tag:
    backgroundColor: "{colors.raise}"
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    rounded: "{rounded.tag}"
    padding: "4px 6px"
  tag-gold:
    textColor: "{colors.gold}"
  stamp:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.gold-ink}"
    padding: "7px 12px 6px"
  tile:
    backgroundColor: "{colors.sunk}"
    rounded: "{rounded.md}"
    padding: "12px 14px"
  row-card:
    backgroundColor: "{colors.sunk}"
    rounded: "{rounded.md}"
    padding: "12px 14px"
  tooltip:
    backgroundColor: "{colors.tooltip-black}"
    rounded: "{rounded.tooltip}"
    width: "380px"
---

# Design System: Exile Companion

## Overview

**Creative North Star: "Tooltip First"**

The game's own item tooltip is the centrepiece of every answer, and the verdict is stamped onto it. Everything around the tooltip is a quiet, near-black workbench: flat panels a step lighter than the page, 1px borders, 8px corners, condensed uppercase type for the shell. One gold accent marks the single thing that matters on screen: where you are, what to press, the answer, the next step.

Players glance at this between maps, on a second monitor or a phone. So density is moderate, numbers are big, and the answer is readable from across a desk. The tooltip is drawn to look like the game's, so players recognise an item before they read a word. This replaces the generic dark dashboard (sidebar, blue accent, cards of text) that most PoE sites ship.

**Key Characteristics:**
- Near-black ground, flat panes, tonal steps instead of shadows.
- Oswald caps for the shell (wordmark, tabs, pane titles, verdict word); Barlow for reading; Cinzel only for item names in tooltips.
- Gold is the only accent. Rarity colours appear on item names only.
- The tooltip is game-accurate: black body, double frame, name plate with diamond studs, mods in magic blue.
- Icons are lucide-react line icons, 16-18px, in `faint` or `muted` (gold only when they mark the action or the tip).

## Colors

A cold near-black neutral ramp with warm off-white text, one hot gold, and the game's own rarity palette kept inside tooltips and item names.

### Primary
- **Exalted Gold** (`gold`): the active tab underline, `.btn-primary`, the verdict stamp, the price figure, the current build step, the next row card, links, focus rings, text selection, the progress bar. Hover on gold fills uses `gold-hover`. Text on gold is always `gold-ink`. Tinted surfaces use `--gold-soft` (gold mixed 14% into `panel`): the next row card and the tip.

### Neutral
- **Abyss** (`bg`): page background and the sticky top bar (92% with blur).
- **Panel** (`panel`): every pane.
- **Raised** (`raise`, hover `raise-hover`): default buttons, chips, tags, the user's chat bubble, hover on icon buttons.
- **Sunk** (`sunk`): anything set into a pane: fields, the paste box, tiles, row cards, gear slots, the assistant's chat bubble, prices.
- **Rule** (`line`) and **Strong Rule** (`line-strong`): 1px borders; strong for buttons, steps and hover borders.
- **Bone** (`text`), **Ash** (`muted`), **Dust** (`faint`): primary text, secondary text and pane titles, then hints, credits and idle icons.

### Status and verdict
- **Up / Equip** (`green`): price up, the EQUIP verdict, the live-prices dot.
- **Down / Error** (`red`): price down, errors.
- **Verdict colours:** each verdict sets `--v` on `.verdict-pane` (`.v-equip` green, `.v-keep` `verdict-keep`, `.v-sell` gold, `.v-salvage` `verdict-salvage`, `.v-vendor` `verdict-vendor`). `--v` colours the verdict word, the stamp, the pane dot and the reason bullets. Nothing else.

### Game colours (tooltips and item names only)
- **Rarity:** `rarity-unique`, `rarity-rare`, `rarity-magic`, `rarity-normal`; in tooltip.css also currency `#b9a37a`, gem `#3fb8a4` and gem attribute colours (str `#d9534f`, dex `#5cb85c`, int `#5b8fd9`). Each tooltip sets `--tt-accent` from its rarity class and derives its frame colours from it with `color-mix`.
- **Mod colours** follow the game: explicit `#8f9fff`, implicit `#8f9fe0`, rune `#c9b98a`, enchant `#b8daf2`, crafted `#b4b4ff`, fractured `#a29162`, desecrated `#c7a2e8`, flavour `#af6025` italic.

### Named Rules
**The One Gold Rule.** Gold marks one thing per region: where you are, what to press, the answer, or the next step. If two gold things compete in the same pane, one of them is wrong.

**The Rarity Stays Home Rule.** Rarity colours belong to item names (in tooltips and `.gear-name`). Never use them for UI chrome, headings, buttons or charts.

## Typography

**Display Font:** Oswald (with Arial Narrow), self-hosted, variable 200-700
**Body Font:** Barlow (with Segoe UI, system-ui), self-hosted, 400/500/600/700
**Item Font:** Cinzel (with Georgia), self-hosted, tooltip names only
**Mono:** Cascadia Mono (with Consolas), the paste box only

**Character:** Condensed caps give the shell the feel of a game HUD; Barlow keeps sentences easy to read at a glance; Cinzel echoes the game's own item names.

### Hierarchy
- **Display** (Oswald 600, clamp(44px, 5vw, 68px), 0.95): the verdict word (`.v-word`). The price beside it is Oswald 600 clamp(36px, 4vw, 54px), gold, tabular figures.
- **Headline** (Oswald 600, 22px, caps, 0.02em): the wordmark. The stamp is Oswald 600 19px caps.
- **Nav** (Oswald 500, 19px, caps, 0.03em): top tabs. 17px under 760px.
- **Pane title** (Oswald 500, 16px, caps, 0.06em, `muted`): every pane heading, with a 17px lucide icon.
- **Title** (Barlow 600, 22px): character class, plan title. Guide name is 19px.
- **Body** (Barlow 400, 16px/1.5): reading text; long text capped at 60-66ch. Secondary text is 14px or 13px in `muted`.
- **Label** (Barlow 600, 11px, caps, 0.08em, `muted`): tile labels, gear slot labels, trade group headings, tags. `.pane-sub` (500 11px caps, `faint`) is a count or state under a pane title, such as "3 points to spend".
- **Item name** (Cinzel 600, 20px; base line 17px): tooltip name plate only.

### Named Rules
**The Caps Are For The Shell Rule.** Oswald caps are for the wordmark, tabs, pane titles, the stamp and the verdict word. Sentences, buttons and item text stay in Barlow, sentence case.

**The Tabular Money Rule.** Every price, count and minute uses `font-variant-numeric: tabular-nums`.

## Layout

- **Shell:** sticky top bar 68px high, a three-column grid (brand | tabs | league status). Content max width 1480px, page gutter 28px.
- **Page grid (`.layout`):** main column plus a 380px side column (character card, then the chat filling the rest). The side column is sticky at top 88px.
- **Rhythm:** 20px between panes and grid columns; 18px pane padding; 10-12px inside lists and rows; 6-8px between chips and tags.
- **Loot (`.loot`):** item column 320-440px, then the verdict pane.
- **Build (`.build-cols`):** three equal columns (passives, gems, gear) under the guide header.
- **Tonight (`.plan-grid`):** checklist, plus a 260-340px side column (trades, tip).

### Responsive
- **1320px:** Build columns go from 3 to 2.
- **1180px:** Loot stacks: tooltip above verdict. Tabs tighten (17px, 10px padding) so five fit.
- **1040px:** the brand badge hides and the league picker shortens (ellipsis); the side column drops below the main column and stops being sticky; the chat gets a fixed 560px height; Tonight stacks.
- **960px:** the top bar wraps: brand and the league picker with the top-bar buttons on row one, the tabs (46px tall, sharing the width) on row two. The league picker is what gives way when space runs out.
- **760px:** the phone header: short status, no phone-sync or GitHub button, tabs 14px. Gutter 16px, gaps 16px, Build one column, verdict actions stack, the Tonight ask row stacks.

## Elevation & Depth

Flat by default. Depth comes from tonal steps: `sunk` below `panel` below `raise`, each with a 1px rule. Shadows appear only where something sits on top of the page.

### Shadow Vocabulary
- **Tooltip lift** (`0 12px 32px rgb(0 0 0 / 55%), 0 2px 6px rgb(0 0 0 / 40%)`): item and skill tooltips.
- **Stamp lift** (`0 6px 16px rgb(0 0 0 / 55%)`): the verdict stamp lying over the tooltip corner.
- **Gold halo** (`0 0 0 3px` gold at 18-25%): field and composer focus, the current build step.
- **Active underline** (`inset 0 -3px 0 gold`): the current tab.

### Named Rules
**The Flat Pane Rule.** Panes never cast shadows and are never nested inside other panes. Put sunk tiles or row cards inside a pane instead.

## Shapes

Soft but firm corners: 8px for panes, tiles, row cards, gear slots and the composer; 6px for buttons, fields and steps; 4-5px for tags, the stamp and small chips; 999px only for `.chip` suggestions. Tooltips are nearly square (2px) to match the game. Diamonds are the one recurring ornament: tooltip name plate studs, tooltip separators and the gem dot in Build lists are all squares turned 45 degrees.

## Components

### Buttons
- **Default (`.btn`):** `raise` fill, `line-strong` border, Barlow 600 14px, 40px tall, 16px icon gap 8px. Hover: border `faint`, fill `raise-hover`. Active: moves down 1px. Disabled: 45% opacity.
- **Primary (`.btn-primary`):** gold fill, `gold-ink` text; hover `gold-hover`. One per pane at most (Search trade, Connect, Plan).
- **Modifiers:** `.btn-sm` (32px, 13px), `.btn-wide` (full width).
- **Icon button (`.icon-btn`):** 32px square, no border, `muted` icon; hover `raise`; `aria-expanded="true"` turns it gold.
- **Text link (`.link`):** gold, underline at 40% that goes solid on hover; `.link-quiet` uses `muted`.

### Chips and tags
- **Chip (`.chip`):** pill suggestion buttons (example questions, example plans). `raise` fill, `line` border; hover border mixes in gold.
- **Tag (`.tag`):** small caps label on a row (passive kind, Support, plan step kind). `.tag-gold` marks only the first or next item.

### Panes
- **`.pane`** is the one container: `panel` fill, 1px `line` border, 8px corners. `.pane-head` (min 52px, 12px 18px padding, bottom rule) holds `.pane-title` (icon + caps), optional `.pane-sub`, and `.pane-tools` pushed right. `.pane-body` pads 18px.

### Inputs
- **`.field`, `.paste-box`, `select`:** `sunk` fill, 1px `line` border, 6px corners. Hover border `line-strong`. Focus: gold border plus the gold halo, no outline. The paste box uses the mono font.
- **Composer (`.composer`):** the chat input; the same sunk box wraps a borderless textarea and icon buttons; `:focus-within` gets the gold border and halo. The send icon is gold, `faint` when disabled.
- **Inline edit (`.char-value`):** looks like text; hover shows `raise`; editing swaps in an input with a gold border.

### Navigation
- **Tabs (`.tab`):** Oswald caps in `muted`, full bar height. Hover `text`. Current (`aria-current="page"`): gold text and a 3px gold underline. Focus ring sits inside (-4px offset).
- **Status (`.status`):** a dot and short text on the right: green dot with a halo for live prices, gold for last league, pulsing gold while busy. Under 760px only the short label shows.

### Item tooltip (signature)
- **`.tt`** plus a rarity class (`.tt-normal`, `.tt-magic`, `.tt-rare`, `.tt-unique`, `.tt-currency`, `.tt-gem`, `.tt-gem-str/dex/int`). Max 400px, pure black body, centred Cinzel serif text (with Barlow for utility badges and long gem descriptions), and the item's 2D art centred below the flavour text.
- **Name plate (`.tt-head`):** a subtly patterned rarity-tinted band with top/bottom gilded rules and ornate inline-SVG filigree crests at both ends tinted from `--tt-accent`. Gem tooltips (`.tt-head-gem`) drop the crests and show the gem icon left.
- **Separators (`.tt-sep`):** a subtle fading hairline tinted from `--tt-accent`.
- **Lines:** `.tt-dim` labels, `.tt-value` white values, `.tt-mod-*` game mod colours, `.tt-tier` small boxed tier, `.tt-keyword` dotted underline with a glossary hover, `.tt-flag-*` for corrupted, mirrored and similar.
- **Motion:** fades up 3px over 120ms, only without reduced motion.

### Verdict stamp (signature)
- **`.stamped`** wraps a tooltip; **`.stamp`** sits over its top-right corner (-14px, -10px): Oswald caps 19px on the verdict colour, `gold-ink` text, 5px corners, stamp lift shadow. Text is "VERDICT · PRICE", for example "SELL · 4 EX".
- **Motion:** lands from 1.35x scale, -4 degrees and a 2px blur over 420ms (`cubic-bezier(0.16, 1, 0.3, 1)`), only without reduced motion. It re-runs when the verdict changes.

### Verdict pane
- `.v-word` (display) and `.v-price` (gold) on one baseline row, then `.v-headline`, `.v-reasons` (bullets in `--v`), a 2x2 grid of `.tile` stats (label, 20px value, small note, `.up`/`.down` trend icons), and `.v-actions` (two buttons, the trade search is primary).

### Row cards and lists
- **`.row-card`:** sunk, 1px rule, 8px corners, 12px 14px padding. `.row-card-next` gets a gold border and `gold-soft` fill (the next step to take). `.row-card-done` drops to 60% opacity and strikes the name in Tonight.
- **`.gear-slot`:** a sunk button row (slot label, rarity-coloured name, chevron). Open: gold border, chevron flips, the tooltip shows below.
- **Build stepper (`.step`):** 40px squares with Oswald numbers. Past steps are gold at 75%, the current one is solid gold with the halo.
- **Guide versions (`.guide-versions`):** only for guides with alternative builds. A "Version" caps label and a segmented control like the Tree tab's Patch switch (the picked one gold on `raise` with a 2px gold underline), above the stepper; it wraps to full-width rows on a phone.

### Chat
- `.msg-user` is a `raise` bubble on the right (max 88%); `.msg-assistant` is a sunk bubble full width; `.msg-error` has a red border and text. 10px corners. Lookup results render as cards inside the assistant message.

### Passive tree (Tree tab)
- **`.tree-pane`** holds a toolbar (`.tree-bar`: loadout select and icon buttons, class and ascendancy selects, search), then the canvas (`.tree-stage`, near-black `bg`), then a legend row. The zoom buttons float top-right in a small panel.
- **Nodes are the game's art** (icons cut to circles, greyed until taken; the game's frames in three states) once a node is at least 9px across; further out they are plain dots so the whole tree stays readable. Taken lines are gold; lines not taken are `line-strong`.
- **Gold marks what's taken.** The path a click would take is dashed gold; what a click would refund is red.
- **Compare** is the one place with a second colour: `--compare-b` (`#c9d4ff`, the same cool white as the keep verdict) marks passives only in the second loadout; only in the first is gold; in both is `text`. Use it nowhere else.
- **Weapon sets** are the other exception: `--set-1` (warm `#e8835f`) and `--set-2` (teal `#6fc2a4`) mark passives taken for weapon set I or II, on their lines, a ring around their art, the `Main / Set I / Set II` switch (`.tree-modes`, a segmented control under a 2px underline) and the legend. Nowhere else.
- **Attribute nodes** show the attribute picked (the game's Strength, Dexterity or Intelligence icon); the tap card has three chips to change it (`.tree-attr`).
- **A socketed jewel** is a small diamond in its rarity's colour inside the socket, the one rarity colour drawn outside a tooltip, because it stands for the item; its tooltip is the jewel's name, base and mods. The tap card of a taken socket has a paste box (`.tree-jewel`) or a "Take out" button.
- **Tooltips** reuse `.tt` with `.tt-passive-{s,n,k,j,asc}` accents (grey-brown, pale gold, deep gold, green-grey, lilac); stat lines in the mod blue.

### Tip and prices
- **`.tip`:** a gold-tinted box (`gold-soft`, gold border at 40%) with a gold lightbulb icon. One per plan.
- **`.price`:** sunk pill-box with a gold tabular value, green/red change and a `faint` note; `.price-thin` uses a dashed border for thin markets.

## Do's and Don'ts

### Do:
- **Do** use the CSS variables at the top of `src/styles.css`; add a new colour there before using it twice.
- **Do** build every new section from `.pane` + `.pane-head` + `.pane-body`, with a lucide icon in the title.
- **Do** show any item as the real tooltip (`ItemTooltip`), never as a text card.
- **Do** keep gold for one thing per region: the current tab, the one primary button, the answer, the next step.
- **Do** use `tabular-nums` for prices, counts and minutes.
- **Do** wrap every animation in `prefers-reduced-motion: no-preference`.
- **Do** check every layout at 1320, 1180, 1040 and 760px wide.

### Don't:
- **Don't** add a second accent colour (no blue buttons, no purple highlights).
- **Don't** use rarity colours outside item names and tooltips.
- **Don't** nest panes or give panes shadows.
- **Don't** put Oswald caps on sentences or button labels.
- **Don't** add a small uppercase label above a heading; the pane title is the heading.
- **Don't** use emoji or text glyphs as icons; use lucide-react.
- **Don't** redraw the tooltip frame from images; it stays CSS so it scales and recolours by rarity.
- **Don't** return to the generic dark dashboard: no sidebar navigation, no blue accent, no stacks of text cards.
