# Audit 02 — Complete UI/UX, Visual Design, Responsive & Accessibility Audit

*Covers Audit Phase 4 · Inspected against `apps/web/DESIGN.md`, `apps/web/PRODUCT.md`, all 11 pages, 7 components, `TreeView.tsx`, `tokens.css`, and `app.css`.*

---

## 1. Overall UX & Visual Design Assessment

### What Works Well (Preserve These)
- **Disciplined "Assembly Sheet" visual language (`tokens.css`, `app.css`, `DESIGN.md`):** Slate tonal surfaces (`--ground` `#18212b` → `--plate` `#202b37` → `--plate-2` `#283644`), crisp `Archivo` variable typography with expanded numerals for step plates, and strict semantic restraint—Highlighter Magenta (`--mark` `#f25ca2`) is reserved exclusively for "do this next" / "new in this step".
- **Strong glanceability & progressive disclosure:** `CharacterPage` leads with a plain-language verdict, severity-sorted urgent fixes, and expandable stat rows (`CharacterPage.tsx:65-95`). `PlanPage` pairs sticky `CompareBars` with numbered `StepPlate` cards (`PlanPage.tsx:66-146`).
- **Thoughtful color-blind & semantic redundancy:** `ResistanceBudget` (`Compare.tsx:94-141`) pairs coral danger states with `TriangleAlert` (`aria-label="Urgent"`) and explicit text (`"N% to go, fix first"`). `PlainExactToggle` (`JourneyHeader.tsx:15-26`) cleanly serves both newer players ("Plain language") and veterans ("Exact PoB labels").
- **Honest boot/progress UX:** `ImportBox` (`ImportBox.tsx:56-65`) explains the 3–4 s WASM engine boot vs build parsing; `AskPanel` (`AskPanel.tsx:204-222`) shows a 3-stage dashed checklist (`Build facts → Model → PoB check`).

### Core Structural UX Problems
1. **Navigation trap (`BUG-001`):** Once any character (or the example) is loaded, there is no button anywhere in `Rail`, `JourneyHeader`, or `CharacterPage` to switch characters or return to `StartPage`.
2. **Broken cross-page deep links (`BUG-002`):** Clicking "See the fix", "Replace in step N", or "Swap in step N" navigates to `#/plan?step=<id>`, which immediately resets on mount.
3. **Trust erosion between exact PoB numbers and estimates (`UX-001`, `CALC-001`):** Multi-step checked totals linearly sum deltas without PoB recalculation, AI prose outranks PoB's `checkNote` visually, and example-mode indicators disappear on narrow/AI/Feedback screens.
4. **Missing deterministic upgrade engine & breakdowns (`UX-002`):** Non-AI users importing a real build get no stat breakdowns (`CharacterPage.tsx:43-45`) and only an unranked `DiffPlan` (`PlanPage.tsx:158`).
5. **Accessibility gaps (`A11Y-001`–`A11Y-004`):** Mouse-only PixiJS tree, missing `<h1>` on 3 views, non-compliant `role="radiogroup"`, and WCAG 1.4.11 border/text contrast failures.

---

## 2. Specific Usability, UI, Navigation, Mobile & Accessibility Findings

### 2.1 UX & Information Architecture

#### `UX-001` — Verified PoB calculations blur with linear estimates, AI prose, and example data
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/components/StepPlate.tsx:94-114`, `apps/web/src/state/journey.tsx:226-228`, `apps/web/src/styles/app.css:891`, `apps/web/src/App.tsx:60`
- **What is wrong:** (1) Checking multiple steps in `PlanPage` displays linearly summed totals (`addStats`, `CALC-001`) in `CompareBars` identically to exact PoB calculations; (2) on AI `StepPlate`s, unverified LLM prose (`step.why`) uses primary body size/color (`--ink-2`) while PoB's verification badge (`step.checkNote`) is smaller and dimmer (`--dim`, `--fs-xs`); (3) at `≤960px`, `.example-note` in `Rail` is hidden (`app.css:891`), and on `AiPage`/`FeedbackPage` `JourneyHeader` is hidden (`App.tsx:60`), leaving zero example-mode indicator.
- **Why it matters:** Undermines `PRODUCT.md` Principle 1 ("Never show an estimate as if it were exact") and player trust in PoB accuracy.
- **Who it affects:** All players reviewing AI plans or multi-step previews.
- **How to improve:** Recalculate combined steps via PoB (`CALC-001`) or explicitly badge multi-step sums as `"~Estimated combined total"`; visually elevate PoB `checkNote` / provenance badge above AI prose; render a persistent compact `Example data` banner on all routes when in example mode.

#### `UX-002` — Real builds lack PoB stat breakdowns and non-AI upgrade ranking
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/pages/CharacterPage.tsx:43-45`, `apps/web/src/pages/PlanPage.tsx:158-171`
- **What is wrong:** Expanding any stat on `CharacterPage` for a real build displays `"Full breakdowns from Path of Building arrive in a later version."` (`L43-45`). On `PlanPage`, a player without an OpenRouter key gets only an unranked `DiffPlan` (if they pasted a real target) or an empty plan (if no target).
- **Why it matters:** The example build promises ranked, numbered steps and expandable stat breakdowns; real builds deliver neither without an AI key.
- **Who it affects:** All non-AI users and new players trying to understand why they die or deal low DPS.
- **How to improve:** Prioritize the deterministic P2 upgrade engine (Decision D2/D13) and export top stat contributors from PoB (`calcsTab.mainOutput` breakdown sources) for `CharacterPage`.

#### `UX-003` — Multi-step UI only highlights the first undone gem/passive step; double-badge collision on Gear
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/pages/SkillsPage.tsx:10, 37-46`, `apps/web/src/pages/TreePage.tsx:41`, `apps/web/src/pages/GearPage.tsx:39-48`
- **What is wrong:** `SkillsPage` and `TreePage` use `.find(...)` to highlight only the *first* undone gem/passive step, ignoring subsequent steps (even when `TreePage` is opened via `?focus=` from a second passive step). On `GearPage`, if a slot has both an AI step `flag` and a real target `diff`, both `<a>` badges render in `.item-slot`, crowding the card header.
- **Why it matters:** Players with multiple gem/passive upgrades lose cross-page guidance; gear cards look cramped.
- **Who it affects:** Players with multi-step AI plans and target comparisons.
- **How to improve:** Highlight all undone gem/passive steps (respecting `?focus=` on `TreePage`) and consolidate Gear slot badges into a single grouped badge row.

#### `UX-004` — Disabled "Coming soon" stubs occupy prime CTA space; missing passive-diff loading state
- **Severity:** Low | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/pages/StartPage.tsx:28-37`, `apps/web/src/pages/TargetPage.tsx:67-76`, `apps/web/src/components/DiffPlan.tsx:52-55`, `apps/web/src/pages/GearPage.tsx:64`, `apps/web/src/pages/SkillsPage.tsx:62`
- **What is wrong:** Disabled "Sign in" (GGG OAuth, blocked indefinitely per D11) and "Browse" (`poe.ninja`, blocked per D8) cards sit prominently next to primary CTAs. `DiffPlan.tsx:52-55` hides the entire Passive tree section while `tree-latest.json` loads (causing layout jump). Empty `GearPage`/`SkillsPage` mention the example without a clickable button.
- **Why it matters:** Dead buttons create perceived incompleteness; silent omissions cause jarring layout shift.
- **Who it affects:** First-time visitors and target-comparison users.
- **How to improve:** Demote blocked integrations to compact footnote notes; add a skeleton/loading placeholder in `DiffPlan` while `useTreeData()` resolves; add a "Try the example" button to empty states.

---

### 2.2 Visual Design, Navigation & Mobile

#### `UI-001` — Leftover `<title>`, `TreeView` tooltip clipping, and unfiltered `fit()` bounds
- **Severity:** Low | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/index.html:6`, `apps/web/src/tree/TreeView.tsx:116-118, 155-160, 354-356`
- **What is wrong:** `index.html:6` still has `<title>POETool · Engine spike</title>` (visible in tabs/bookmarks/crawlers before React mounts). `TreeView` tooltip (`left: hover.x + 16, top: hover.y + 16`) is not clamped to container bounds and clips near right/bottom edges. `fit()` computes zoom using `shared.bounds` which still includes filtered-out ascendancy clusters.
- **Why it matters:** Unpolished first impression and unreadable tree node tooltips near screen edges.
- **Who it affects:** All users; especially passive tree inspectors.
- **How to improve:** Update `index.html` title to `POETool — Path of Exile 2 Build Planner`; flip/clamp tooltip position within container dimensions; recompute `bounds` after filtering ascendancy nodes.

#### `NAV-001` — Developer `Engine lab` exposed in production sidebar; missing scroll reset on mobile route change
- **Severity:** Low | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/components/Rail.tsx:125-128`, `apps/web/src/pages/LabPage.tsx:63`, `apps/web/src/styles/app.css:956`
- **What is wrong:** `Rail.tsx:125-128` exposes `Engine lab` to every player in production navigation despite `LabPage.tsx:63` stating "Not part of the player-facing app." At `≤640px`, `.main` becomes the scroll container (`app.css:956`) but never resets `scrollTop = 0` on route change.
- **Why it matters:** Clutters player navigation with internal diagnostics (and exposes `LabPage`'s unguarded parity runner); mobile users land mid-page after navigating.
- **Who it affects:** All players (sidebar) and mobile users (scroll position).
- **How to improve:** Gate `Engine lab` behind `import.meta.env.DEV` or a `#/lab` direct URL / footer debug toggle; reset scroll position in `App.tsx` on `route.page` change.

#### `MOB-001` — Responsive layout defects on `LabPage`, `TreePage`, and `TargetPage`; no touch pinch-to-zoom
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/styles/app.css:754, 851, 945, 947, 963`, `apps/web/src/tree/TreeView.tsx`
- **What is wrong:**
  1. `LabPage` (`.lab { grid-template-columns: 360px minmax(0, 1fr); }`, `L851`) has no responsive breakpoint and overflows below ~760px.
  2. `TreePage`: `.tree-tools` (`L754`) stacks over a large top slice on mobile, `.tree-plan` (`L963`) is `position: fixed; bottom: var(--s4)` overlapping canvas controls, and `TreeView.tsx` lacks two-finger touch pinch-to-zoom.
  3. `TargetPage` `.mirror` (`L945`): `96px` center column forces awkward wrapping of `"Effective Hit Pool"`.
  4. `.brand` (`L947`) hides text with `font-size: 0` instead of `.sr-only`.
- **Why it matters:** Second-screen phone/tablet usage (common while playing PoE 2 on PC/console) is degraded on Tree and Target views.
- **Who it affects:** Mobile and tablet users.
- **How to improve:** Add responsive grid collapse for `.lab`, implement pinch-to-zoom pointer tracking in `TreeView`, make mobile `.tree-plan` collapsible, widen `.mirror` label track or use compact labels on `≤640px`.

---

### 2.3 Accessibility Audit (WCAG 2.2 AA)

#### `A11Y-001` — Missing `<h1>` on 3 views, no skip link, and no route-change focus management
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/App.tsx:61`, `apps/web/src/pages/PlanPage.tsx:67, 86`, `apps/web/src/pages/TreePage.tsx`, `apps/web/src/pages/EmptyCharacter.tsx:11, 20`
- **What is wrong:** `PlanPage`, `TreePage`, and `EmptyCharacter` render no `<h1>` heading. There is no skip-to-content link before `<nav className="rail">`. Hash route transitions never move focus to `<main id="content">` or the new page heading.
- **Why it matters:** Screen-reader and keyboard-only users lose landmark orientation and must tab through the entire rail on every page.
- **Who it affects:** Keyboard-only and screen-reader users.
- **How to improve:** Add a visually hidden (focus-visible) `<a href="#content" className="skip-link">Skip to content</a>`, add semantic `<h1>` (or `.sr-only` `<h1>` on `TreePage`) to every page, and focus `<main tabIndex={-1}>` on route change.

#### `A11Y-002` — Non-compliant `role="radiogroup"` and missing `aria-controls`
- **Severity:** Medium | **Priority:** P2 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/components/JourneyHeader.tsx:20-23`, `apps/web/src/pages/AiPage.tsx:148-155`, `apps/web/src/components/StepPlate.tsx:133`
- **What is wrong:** `PlainExactToggle` and the Free/Paid switch declare `role="radiogroup"` + `role="radio"` but omit roving `tabIndex` and Arrow-key navigation (violating WAI-ARIA APG). `StepPlate`'s "Find on trade" button uses `aria-expanded` without `aria-controls`.
- **Why it matters:** Breaks expected keyboard behavior for assistive technologies.
- **Who it affects:** Keyboard and screen-reader users.
- **How to improve:** Either implement roving `tabIndex` + Left/Right arrow handling or simplify to `role="group"` with `aria-pressed` buttons; wire `aria-controls` on the trade note toggle.

#### `A11Y-003` — `TreeView` PixiJS canvas is mouse-only (zero keyboard accessibility)
- **Severity:** High | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Inspected
- **Files:** `apps/web/src/tree/TreeView.tsx:164-165`, `apps/web/src/pages/TreePage.tsx`
- **What is wrong:** The WebGL canvas has `role="img"` describing mouse controls, but no `tabIndex`, no keyboard pan/zoom/reset buttons, no keyboard node inspection, and no keyboard navigation through search matches.
- **Why it matters:** Complete accessibility barrier on one of PoE 2's defining features; fails WCAG 2.1.1 (Keyboard).
- **Who it affects:** Keyboard-only, motor-impaired, and screen-reader users.
- **How to improve:** Add visible, keyboard-focusable `+` / `-` / `Fit` toolbar buttons, arrow-key panning when canvas is focused, and a keyboard-navigable search match list (`Enter` to jump/inspect node details in an accessible side panel).

#### `A11Y-004` — WCAG AA / 1.4.11 color contrast failures in design tokens
- **Severity:** Medium | **Priority:** P1 | **Confidence:** Confirmed | **Verification:** Verified (computed from `tokens.css` hex values)
- **Files:** `apps/web/src/styles/tokens.css:25-27`, `apps/web/src/styles/app.css:260, 378, 448`
- **What is wrong:**
  - `--line-strong` (`#5a6c7e`) on `--ground` (`#18212b`) = **2.97:1** (fails 3:1 large-text minimum on `.step.is-done .step-num`).
  - `--line-strong` (`#5a6c7e`) on `--plate` (`#202b37`) = **2.62:1** (fails WCAG 1.4.11 3:1 non-text UI border contrast on `.btn`, `.field`, `.chip`).
  - `--line` (`#3a4a59`) on `--ground` (`#18212b`) = **1.68:1** (fails 3:1 on `.segmented` and `.rescell` borders).
  - `--dim` (`#93a3b2`) on `--plate-3` (`#31404f`) = **4.02:1** (fails WCAG AA 4.5:1 for normal text).
- **Why it matters:** Low-vision users struggle to discern input boundaries, completed step numerals, and muted labels on elevated surfaces.
- **Who it affects:** Low-vision users and players on lower-contrast monitors.
- **How to improve:** Lighten `--line-strong` to ~`#6d8196` (≥3.2:1 on `--plate`), lighten `--dim` to ~`#a2b2c1` (≥4.8:1 on `--plate-3`), and use `--line-strong` for interactive control borders.

---

## 3. Task-Based Player Scenario Evaluation

| # | Realistic PoE2 Player Scenario | Entry Point | Outcome | Key Gaps / Friction |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Find a league starter for a limited budget** | `TargetPage` | **Blocked** | "Browse popular builds" is disabled; no budget filtering or build discovery. |
| 2 | **Find a popular build using a specific skill** | `TargetPage` | **Blocked** | No build index or skill search; player must find a PoB code externally. |
| 3 | **Compare two builds** | `StartPage` → `TargetPage` → `PlanPage` | **Works (partial)** | Clear mirror bars & diff; misses `<Config>` differences (`CALC-004`), gear tier magnitudes (`DATA-001`), and target resistances on `TargetPage`. |
| 4 | **Understand why a particular item is used** | `GearPage` → `PlanPage` (`AskPanel`) | **Partial** | Requires OpenRouter key; no click-to-ask on an item card; no game-data citations (`AI-005`). |
| 5 | **Import a personal build (and later update it)** | `StartPage` | **Broken on update** | First paste works smoothly; updating/switching character is blocked by `BUG-001` (no UI path back to `StartPage`). |
| 6 | **Identify why a build is dying** | `CharacterPage` | **Partial** | Catches elemental/chaos res gaps (`RESIST_CAP=75`); lacks Armour/Evasion/Block/Max-Hit/Ailment breakdowns (`CALC-003`, `UX-002`). |
| 7 | **Find an upgrade within a defined budget (e.g., 5 Divines)** | `PlanPage` (`AskPanel`) | **Partial / Unreliable** | No price data (`poe.ninja` economy not integrated); AI can hallucinate mirror-tier rares (`BUG-008`). |
| 8 | **Validate a proposed upgrade** | `PlanPage` (`StepPlate`) | **Works (single step)** | Single-step PoB `whatif` works; multi-step validation uses invalid linear math (`CALC-001`); no PoB export of applied changes. |
| 9 | **Save and revisit an AI recommendation** | `PlanPage` | **Broken on reload** | `advice` persists, but `done` checklist is wiped on every page reload (`BUG-003`) and only 1 advice result is stored (`ARCH-001`). |
| 10 | **Research a specific game mechanic** | `AskPanel` | **Weak** | No structured PoE 2 knowledge base, patch notes, or source citations (`AI-005`); purely ungrounded LLM text. |
