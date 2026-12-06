---
name: POETool
description: PoB-accurate numbers as a numbered assembly sheet a new PoE 2 player can act on.
colors:
  ground: "#18212b"
  rail: "#111920"
  plate: "#202b37"
  plate-2: "#283644"
  plate-3: "#31404f"
  ink: "#e8edf1"
  ink-2: "#c4cfd8"
  dim: "#93a3b2"
  line: "#3a4a59"
  line-strong: "#5a6c7e"
  mark: "#f25ca2"
  mark-soft: "rgba(242, 92, 162, 0.15)"
  mark-ink: "#ffc4de"
  gain: "#6fd39a"
  loss: "#ff8a7a"
  loss-soft: "rgba(255, 138, 122, 0.12)"
  fire: "#ff9e5e"
  cold: "#7cc4ff"
  lightning: "#f7e26b"
  chaos: "#c08bff"
  rarity-normal: "#d6d9dc"
  rarity-magic: "#9a9aff"
  rarity-rare: "#f2e86b"
  rarity-unique: "#e0913f"
  gem: "#3ec7bf"
typography:
  numeral:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "56px"
    fontWeight: 900
    lineHeight: 0.9
    fontVariation: "'wdth' 125"
  display:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.02em"
    fontVariation: "'wdth' 105"
  headline:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 750
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  verdict:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 500
    lineHeight: 1.4
  title:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "14.5px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "'tnum'"
  body-small:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 600
    lineHeight: 1.3
rounded:
  control: "7px"
  box: "9px"
  plate: "12px"
  pill: "999px"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "20px"
  s6: "24px"
  s7: "32px"
  s8: "40px"
  s9: "56px"
components:
  button:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "7px 14px"
    height: "36px"
  button-hover:
    backgroundColor: "{colors.plate-2}"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    rounded: "{rounded.control}"
    padding: "7px 14px"
    height: "36px"
  button-mark:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "7px 14px"
  button-mark-pressed:
    backgroundColor: "{colors.mark-soft}"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.control}"
  field:
    backgroundColor: "{colors.rail}"
    textColor: "{colors.ink}"
    rounded: "{rounded.box}"
    padding: "12px 14px"
  plate:
    backgroundColor: "{colors.plate}"
    rounded: "{rounded.plate}"
    padding: "20px"
  step-next:
    backgroundColor: "{colors.plate-2}"
    rounded: "{rounded.plate}"
  step-later:
    backgroundColor: "transparent"
    rounded: "{rounded.plate}"
  parts-box:
    backgroundColor: "{colors.ground}"
    rounded: "{rounded.box}"
    padding: "12px 16px 16px"
  chip:
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 11px"
  chip-new:
    backgroundColor: "{colors.mark-soft}"
  nav-item-current:
    backgroundColor: "{colors.plate-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.box}"
---

# Design System: POETool

## Overview

**Creative North Star: "The Assembly Sheet"**

Upgrades read like a flat-pack instruction sheet: numbered steps, each naming the exact parts you need, then showing what the build becomes. The ground is slate ink, plates sit one tone lighter, and everything is drawn in pale line ink with 1.5px strokes. One highlighter magenta marks the single thing to do next. The product refuses the genre default of a dark, gold-trimmed stat table with an unranked suggestion list.

Density is moderate and glanceable: the key answer on each screen (a verdict sentence, the compare bars, step 1) reads in one look; depth is one click away (expandable stat rows, collapsed later steps). The app is an operating tool, so nothing decorates and nothing moves on its own except the one preview draw-in.

**Key Characteristics:**
- Target as outline, you as fill, the step's gain as a highlighter segment growing in place.
- State is carried by form first: dashed = later, solid = open, 2px magenta = next, filled/check = done.
- One family (Archivo), expanded black numerals, normal-width UI.
- Flat tonal layering; line work, not shadows.
- Every screen ends in a next step.

## Colors

A cool slate world in line ink, with one hot accent and colour otherwise reserved for meaning or game data.

### Primary
- **Highlighter Magenta** (mark): "do this next" and "new in this step" only. The next step's 2px border and numeral, the next journey ring, the preview gain segment, new chips, flagged gear, swap supports, planned tree path, Preview button border. **Highlighter Pink Ink** (mark-ink) is its text form for target/preview values on dark ground; **Highlighter Wash** (mark-soft) is its fill.

### Secondary (semantic, numbers and danger only)
- **Gain Green** (gain): positive deltas, step headline gains, `+` in swap lists, parity passes.
- **Loss Coral** (loss): negative deltas, invalid fields, and danger. Its wash (loss-soft) fills urgent resistance cells and high-severity fixes.

### Tertiary (game data only)
- **Element hues** (fire, cold, lightning, chaos): resistance icons only.
- **Rarity hues** (rarity-normal/magic/rare/unique) and **Gem Teal** (gem): item names and mods, gem names and support dots, gem parts.

### Neutral
- **Slate Ink Ground** (ground): page and tree canvas. **Deep Rail** (rail): the rail, fields, tooltips, inline notes, tree overlays. **Plates 1–3** (plate, plate-2, plate-3): each container one step lighter; plate-2 is the current/next surface, plate-3 the checked segment.
- **Line Ink** (ink): text, the "you" fill, primary buttons, done marks, focus ring. **ink-2**: secondary text. **dim**: labels, captions, the target outline. **line / line-strong**: dividers and borders; line-strong for dashed later steps and control borders.

### Named Rules
**The One Highlighter Rule.** Magenta means only "do this next" or "new in this step". Never decoration, never a brand colour, never a heading. The brand mark is drawn in ink (currentColor).

**The Meaning-Only Colour Rule.** Green and coral appear on numbers, deltas and danger, never as UI chrome. Element and rarity colours appear only on game things.

**The Red Means Danger Rule (amendment to the world).** Coral also marks danger: a stat far below its cap (a resistance 30%+ under the 75% cap). Never by colour alone: it always comes with a 2px border, a warning-triangle icon, and words ("N% to go, fix first").

## Typography

**Display and body font:** Archivo variable (weight 100–900, width 62–125%), self-hosted, with system-ui fallback.

**Character:** one engineered grotesque doing everything; width is the expressive axis. Expanded black numerals give the sheet its instruction-manual voice while UI text stays normal width. Tabular numerals are on globally.

### Hierarchy
- **Numeral** (900, width 125%, 40px collapsed / 56px open, 32/40px on phones): step numbers and how-to numbers only.
- **Display** (800, width 105%, 40px, 1.08): the start page headline (28px on phones).
- **Headline** (750, 28px, 1.15): page titles.
- **Verdict** (500, 21px, 1.4, max 58ch): the plain-language summary sentence on Character.
- **Title** (700, 17px, 1.3): step titles, section titles, build names, stat values (750).
- **Body** (400, 14.5px, 1.5): running text, max 60–66ch. Body-small (13.5px) for buttons and secondary text.
- **Label** (600, 12.5px): rail groups, parts-box title, captions, chips. No uppercase, no tracking.

### Named Rules
**The Expanded Numeral Rule.** Width 120–125% with weight 800–900 is reserved for counted things: step numerals, journey marks, part quantities, the brand wordmark. Everything else stays at normal width.

**The No Eyebrow Rule.** No kickers above titles. A step's kind (Gear / Skill gem / Passive tree) is a 16px icon leading the title, with the kind name as screen-reader text.

## Layout

App shell (D44): a site header across the top (brand, Guild test badge, Home and the tool groups, then the current character, Ask AI and Settings), and under it the page: a tool's tab bar, if it has one, over a scrolling main area (padding 24/32/40). Ask AI opens the chat as a 400px column at the right. Spacing on a 4px base (s1–s9). Pages are two-column at desktop: Plan (compare 340–430px + plan), Character (content + 320–400px aside), Target (content + 300–380px). The Tree page is a full-bleed canvas with overlaid tools.

Breakpoints:
- **≤1240px:** Plan compare narrows to 280–340px; Character, Target and Start go to one column.
- **≤960px:** the tool groups move into a Menu button's panel (Home, the groups, then Saved builds, Settings, Send feedback); the character pill drops its second line.
- **≤760px:** Plan goes to one column. The four compare bars become a compact sticky strip above the plan (2x2, short labels such as "Damage", the target number hidden because the outline shows it); resistances move below the plan. Above 760px the compare column stays sticky beside the plan.
- **≤640px:** the whole main area scrolls so the build header scrolls away and only the compare strip stays; the brand collapses to its mark; Ask AI keeps only its icon and Settings moves into the menu; resistance cells go 2x2; the tree's step card pins to the bottom edge. Nothing clips.
- Container queries: a step body stacks under 600px of plan width; resistances go 2x2 under 420px.

**The Preview Where You See It Rule.** At every width the compare bars stay on screen beside or above the plan, so "Preview in my build" draws where it is seen. On phones the open step's actions may sit just below the first screen; that trade is accepted.

## Elevation & Depth

Flat. Depth is tonal (ground → plate → plate-2 → plate-3, rail darker than ground) plus 1–2px line work. The single shadow is the tree tooltip (`0 10px 28px rgba(5, 9, 13, 0.55)`), which floats over a busy canvas.

**The Line Not Shadow Rule.** Separate things with a tone step or a line, never a shadow; hard offset shadows are not part of this world.

## Shapes

Radius by hierarchy: controls 7px < boxes 9px < plates 12px; pills for chips, tags and name pills. Borders are 1.5px (`--stroke`) for drawn outlines and 1px for dividers; 2px is reserved for emphasis (next step, flagged, urgent, keystones). Icons are line icons (lucide) at 14–22px, stroke 2, inline SVG. Circles carry journey marks and part icons.

**The Dashed Later Rule.** Dashed = later or provisional (later steps, journey marks, engine loading, example note), solid = current or open, filled or check = done.

## Components

### Buttons
- **Shape:** 7px radius, 36px min height (30px small), 1.5px border.
- **Default:** transparent with line-strong border; hover plate-2 with ink-2 border.
- **Primary:** ink fill, ground text; hover white. Used for the step's main action (Find on trade, Show on tree, Open skills) and next-step links.
- **Mark:** magenta border, ink text, wash when pressed. Only "Preview in my build" (aria-pressed).
- **Quiet:** borderless ink-2 (Mark done / Undo).
- **Disabled:** 45% opacity. Focus: 2px ink outline, 2px offset, everywhere.

### Step plate (signature)
Grid of numeral column (64px) / title + first sentence of the reason / gain headline (green). States: **later** dashed line-strong, transparent; **next** 2px magenta, plate-2, magenta numeral; **open** solid, plate, 56px numeral; **done** 1px line, dim title and numeral, gain in dim. Screen readers hear "do this next" / "done". Open body: plain-language why, "what changes" chips (new ones washed in magenta, deltas in green/coral), actions, and the parts box.

### Parts box ("You need")
Ground-filled box, 1.5px line-strong, 9px radius. Each part: expanded quantity ("1×"), 36px ink-2 circle icon, name, mod lines tinted by game tone (magic blue, gem teal). Dashed dividers between parts. The real-differences plan reuses it inline as "Look for" (max 480px) listing missing mods.

### Compare bars
Per stat: label, value ("now → preview of target"), a 14px track. Target is a 1.5px dim outline, you are an ink fill, the preview gain a magenta segment growing in place (a loss is coral hatching). One fixed scale per stat across now, every step and target, so previews never rescale the outline. Legend: Target build / You now / This step adds.

### Resistance cells
Four cells (element icon, value, cap bar, note). Changed by a preview: magenta border and wash, pink value. Urgent (30%+ under cap): 2px coral border, coral wash, warning triangle labelled "Urgent", coral note "N% to go, fix first".

### Navigation (site header and tool tabs)
One header on the deep rail tone (D44). Home, then each tool group (Build, Items, Maps & farming, Levelling) as a link when it has one tool or a small panel listing its tools; only groups with a working tool show (`apps/web/src/app/tools.ts`). The current tool's group gets a 2px ink underline. At the right: the character pill (name and level/class; its panel opens the character, copies the PoB code, switches to a saved build, opens another), Ask AI, and a Settings icon. Under the header a tool with several views shows a tab bar (Character: Overview, Passive tree, Gear, Skills; Planner: Upgrades, Compare with a target), each tab its own route, with the "Example builds" pill and the "Not all in PoB yet" tag at its right. Home leads with the current character (top issue, next upgrade, Resume the planner), then the tools as cards.

### Differences from your target
For real target builds: unnumbered groups (gems, then passives, then gear), each a row with title, plain text, a swap list (`+` green add, `−` dim remove), name pills for notables (keystones in 2px borders, ink, 650), and the "Look for" parts box.

### Chips, tags, pills
Chips 1.5px line-strong pills (new: magenta). Tags and example tag 1px pills in dim/ink-2. Support gems as pills with a teal dot; swap supports 2px magenta.

### Inputs
Deep rail fill, 1.5px line-strong, 9px radius, 12/14 padding; focus 2px ink outline; invalid coral border plus an icon-led coral error line.

### Next-step block
Every screen ends in one: 2px magenta, plate-2, 12px radius, a title, a line of reason and a primary button (Gear and Skills end with "Next: your upgrade plan").

### Supporting pieces
Fix list (high severity: coral border and wash), expandable stat rows with breakdown tables, gear item cards (flagged 2px magenta), feedback options (icon, text, button; three report options and an optional Discord block), the start page's numbered how-to with the PoB version line under a divider, and the dashed engine-loading row (the only spinner).

### Passive tree (PixiJS)
Path of Building's own art on ground, drawn by PoB's rules: each passive's icon (half-size `w` from the catalogue) under its frame (half-size `r`), with PoB's frame sets for allocated, can-allocate and open passives; open icons at half brightness (0x808080 tint, PoB's LessLuminance). Links follow PoB's orbit arcs: open 0x3d4b59, allocated ink. Planned passives get the can-allocate frame plus a magenta ring outside the frame (stroke only, so the art shows) and a magenta path; search hits are cold-blue rings. Without the art (`pnpm catalog:art` not run) it falls back to line art: links 0x2c3a47, rings 0x5a6c7e, notables 0x93a3b2, allocated filled ink. The legend's dots echo the frames (gold for allocated). Colours mirror the tokens; keep them in sync by hand.

Moving around: drag to pan; the mouse wheel or a two-finger pinch zooms about the pointer or the fingers' midpoint (one finger left after a pinch keeps panning, without a jump); double-click fits the whole tree with a mouse only, since two quick taps on touch open and close a passive's details. The canvas takes touch gestures itself (`touch-action: none`), so the page never scrolls or zooms under it. Zoom buttons (in, out, and "Back to your passives", or "Show the whole tree" with no character) sit in a rail-coloured 44px stack at the bottom right, and at the middle of the right edge on phones, clear of the step card pinned to the bottom there. On phones the tree page's build header is compact: the two builds side by side and any tags; the stat-names switch and Copy PoB code don't apply to the tree, so they're hidden there.

### Hover details (PoB's tooltips)
Pointing at a passive, an item card or a gem shows Path of Building's own tooltip for it, text as PoB builds it (stat differences included: "Unallocating this node will give you", "Removing this item from Helmet will give you"), drawn in Archivo on the rail with the tree tooltip's shadow and a 400px cap. PoB's colour codes become the tokens (rarity, gem, gain, loss, elements; ^7 ink, ^8 dim); codes without a token keep PoB's own colour, which is game data. Title-size lines before the first rule are the name (fs-m, 700), later ones head a part (fs-s, 700); PoB's 14px lines are fs-xs; flavour text is italic; PoB's separators are 1px line rules. Desktop-only hints ("Tip: press Ctrl+D") are dropped. The tree shows the catalogue's short tooltip at once and swaps in PoB's when the engine answers, flipping left near the right edge; on touch a tap on a passive shows it and a second tap hides it. Gear cards and gems take it beside them: hover after 120ms with a mouse, on keyboard focus (focus-visible only), or a tap on touch; Escape or scrolling closes it. The example character has no PoB code, so it keeps the plain cards and catalogue tooltips.

### Newer-content note
When a build has things the pinned PoB doesn't know yet (D22), the character page (or the target page, for the target) shows a note under the verdict, above "Things to fix": a neutral `line-strong` box with a circle-alert icon, never coral, since it's a caveat on the numbers, not a danger. Its heading names the PoB version ("Your character has things Path of Building v0.23.1 doesn't know yet"), then one line of why, a list (slot: item name, gems, a count of passives), and "POETool updates the same day Path of Building does." The tool tab bar carries a matching "Not all in PoB yet" tag, styled like "Example data" and linking to the page with the note, so the gear, skills and tree pages say it too.

### Ranked next steps
A real character's plan is headed "Your next steps", with one line saying how many changes Path of Building measured. Below it: any newer-content notes, then "Rank for" and a segmented switch (Both / More damage / Harder to kill; 36px buttons), then the steps. While measuring, the AI panel's dashed stage list shows the four kinds (resistance fixes, support gems, passives, your target's items) with a check, the spinner or a dim circle. Ranked steps are ordinary step plates with no tag: Path of Building's ranking is the default, and only AI steps are marked. The headline leads with the chosen goal's number and states a loss on the other ("+10% toughness, −2% damage"). Order on the page: ranked steps, the AI advice plate, AI steps, "Everything your target has" (the differences list), then "Try them together" collapsed under "For Path of Building users: …" (D33): a PoB user's tool, not the new player's next step.

### Try them together
After the ranked steps, before "Ask for advice": a plate with a leading Layers icon, "Try them together", one line of explanation, then a checkbox per step (title, then "alone +N%" in dim xs; magenta accent; 10px row padding on touch), and "Measure N together". The result sits under a hairline like the AI result: "**Together:** +415% damage, +12% toughness, …" (one measurement of the combined build, never a sum), any steps left out with PoB's reason, a primary "Copy PoB code with these changes", and a foot note saying where to paste it in Path of Building. Changing the selection hides an old result; a new plan re-selects every step. Above the checkboxes, a measured "Better together" pair (at most two) sits in a plate-2 box with a 2px magenta left rule: "**Better together:** X and y add +N% damage together. Alone they add +a% and +b%, which would make about +c%." and a small "Choose these two" button that selects just that pair.

### Guide stages and the Build Planner file
Target page only. A guide with several trees gets a hairline box right under the meta line: "**This guide has N stages.** Compare with the one nearest your level (L):" and a select of PoB's loadout names (or tree titles). Choosing one reopens the target at that stage; "Opening that stage…" in dim xs while it works. Before the next step, "Follow it in the game" is a section (title, lede naming the BuildPlanner folder and that passives aren't included) with one secondary button with a Download icon, "Download for the Build Planner".

### AI advice
The "Ask for advice" plate follows the ranked steps on a real character's plan: a leading Sparkles icon on the title (the kind-icon pattern, no eyebrow), the question in a standard field, common questions as small toggle buttons (pressed: plate-2, ink-2 border), a primary "Ask", and the model with its price at the right in dim text. While asking, a dashed stage list (the loading-row pattern) shows each stage with a check, the spinner or a dim circle. Under the quick questions, a small checkbox "Also suggest changes Path of Building didn't rank" (off by default); "Ask" reads "Waiting for the ranking…" until PoB has ranked. After an answer the form folds away: the answer at body size, then an ordered list of the ranked steps the model picked (title as a link to the step, its reason in ink-2 small below; dim numbers), a line saying what PoB measured, an expandable "left out" list with PoB's reason, and "Ask another question" / "Clear this advice". AI steps reuse the step plate unchanged plus a 1px "AI" tag after the title, a dim gauge-led line saying what PoB measured, and a quiet "Remove from plan". No new colour: magenta stays on "do this next". The AI settings page (opened from the chat panel) is three plates on one 760px column: Model (Free / Paid segmented switch, notes, model select with price per question), the OpenRouter key (connect with a capped key, or paste one; kept in the tab until it closes), and a "What gets sent" list.

### Touch
On coarse pointers (phones, tablets) every button, summary and standalone link is at least 44px tall; small buttons grow to 44px and segmented switches to 40px. Mouse layouts keep their compact sizes.

### Motion
One draw-in: the preview gain segment and fill animate width with exponential ease-out (`cubic-bezier(0.16, 1, 0.3, 1)`, 420–520ms). Hover colour changes 120ms, chevron rotation 160ms, the loading spinner. Nothing else animates on its own; reduced motion zeroes all durations.

## Do's and Don'ts

### Do:
- **Do** reserve Highlighter Magenta (#f25ca2) for "do this next" and "new in this step".
- **Do** show state by form (dashed, solid, 2px, filled, check) and add screen-reader text for it.
- **Do** pair coral with a 2px border, an icon and words whenever it marks danger.
- **Do** draw the target as a 1.5px outline and the player as a fill, on one fixed scale per stat.
- **Do** end every screen in a next step, and label example scenarios with the word "Example".
- **Do** use expanded black Archivo only for counted things.
- **Do** write in plain language: name the part, say why in one sentence, show the number.

### Don't:
- **Don't** use magenta for branding, headings or decoration; the brand mark is ink.
- **Don't** put eyebrows or kickers above titles; use a leading kind icon.
- **Don't** use colour alone for any state or for danger.
- **Don't** add shadows to plates or cards; use a tone step or a line.
- **Don't** use element or rarity colours outside game data.
- **Don't** animate anything except the preview draw-in.
- **Don't** rescale a stat's bar between stages.
