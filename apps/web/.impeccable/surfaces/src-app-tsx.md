---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/pages"]
---

# Main journey: character, target build, upgrade plan

## Scope and mode

Operate. The app shell plus the three-step main journey (Your character → Target build →
Upgrade plan), with Passive tree, Gear and Skills reachable as supporting views. Runs on a
labelled example scenario; real PoB codes load through the engine for character and target stats.

## Audience, task, constraints

New PoE 2 players, glancing while playing or planning between sessions. Task: understand
your character, set a target build, know the next upgrade. Engine boot 3–4 s, load ~0.4 s.
Desktop first, usable at tablet width. Upgrade ranking uses example data until M5.

## Chosen direction and memorable moment

Assembly Sheet. Memorable moment: "Preview in my build" draws the step's gain into the
compare bars as a highlighter segment, and the parts box shows exactly what to get.

## Direction contract

THESIS: Upgrades as numbered assembly steps: each step names the exact parts, then shows
what the build becomes. Refuses the category default of a dark gold-trimmed stat table with
an unranked suggestion list.

OWN-WORLD: Slate ink ground (#18212B) with a deeper rail, plates one step lighter, pale line
ink (#E8EDF1) for outlines and text, one highlighter magenta (#F25CA2) reserved for "new in
this step" and "do this next", green/red only for gains/losses, PoE element and rarity
colours only on game data. Archivo throughout: expanded black step numerals, normal-width UI.
Target as outline, you as fill; 1.5px line borders; dashed = later, solid = next, check = done.

STORY: The player sees how far they are from the target, learns why in plain language, then
does step 1. Every screen ends in a next step.

FIRST VIEWPORT: Left rail (journey steps 1–3, then Explore). Header: your character → target.
Left column: "How you compare" outline/fill bars plus resistance budget. Right column: the
upgrade plan, step 1 open as the highlighted plate with its parts box, Find on trade and
Preview in my build; steps 2–4 compact below.

FORM: Assembly Sheet, position 3 of the grounded list; seed:36e9724267f40d73. Signature
interaction: preview a step, and the gain draws into the bars in highlighter with exponential
ease-out. Motion grammar: one draw-in on preview; nothing else animates on its own.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

Product name (POETool is a working name). Real upgrade ranking (M5). Trade links (M6).
