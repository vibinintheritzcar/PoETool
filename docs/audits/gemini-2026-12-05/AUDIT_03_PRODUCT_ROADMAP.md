# Audit 03 — Product Strategy, Feature Discovery & Integrated Experience

*Covers Audit Phases 7 and 8 · Grounded in actual POETool capabilities, `docs/decisions.md`, `apps/web/PRODUCT.md`, and real PoE2 ecosystem constraints.*

---

## 1. Competitive Product Analysis (Phase 7.1)

| Competitor / Tool | Core Strengths | Core Weaknesses | Differentiating Opportunity for POETool | What NOT to Replicate |
| :--- | :--- | :--- | :--- | :--- |
| **poe.ninja** | Gold-standard ladder meta analytics, skill/item popularity, economy price graphs | No personal character upgrade simulation; no plain-language explanations; build endpoints are internal/closed | Combine poe.ninja's public economy prices with **interactive PoB2 simulation** ("what helps *my* exact character right now?") | Do not scrape poe.ninja's internal build endpoints (violates D8). |
| **Path of Building Community Fork (PoB2)** | Authoritative calculation engine, full item/tree/config editing, same-day patches | Desktop install required; intimidating UI for newer players; no guided "what should I upgrade next?" plan; no plain-language explanations or AI | **Run PoB2 unchanged in the browser** and wrap it in a guided, plain-language upgrade advisor + sandbox + research assistant | Do not rewrite PoB2's calculation formulas or fork its math (D1). |
| **poe2wiki.net / poe2db** | Deep mechanical reference, datamined stats, community-maintained formulas | Static lookup; disconnected from your character's actual stats and gear | Surface relevant wiki/PoB2 entity facts **in-context** on your build's items, skills, and AI explanations with citations | Do not rebuild a full manual wiki editor. |
| **Reddit / YouTube / Guide Sites (Maxroll, Mobalytics)** | Curated league-starter guides, community discussions, leveling notes | Quickly outdated across patches; static guides cannot adapt to *your* current gear/resistances | Import any guide's PoB code as a **Target Build**, diff it against your character, and validate every upgrade step via PoB2 | Do not build a CMS/blog platform for manual guide authoring. |
| **Generic AI Chatbots (ChatGPT / Claude)** | Natural language explanations, broad Q&A | **Hallucinates PoE2 math**, confuses PoE 1 with PoE 2, cannot read your exact build or test `whatif` changes | **PoB-verified AI:** every numerical recommendation is simulated in PoB2 before the player sees it, grounded in `pob2.version` data | Do not let AI estimate DPS/EHP in prose without PoB verification. |

### Why Players Will Return to POETool (Differentiation)
> *"Zero-install, PoB2-exact build intelligence that tells you what to fix next on YOUR character—working out of the box without an AI key, and supercharged with PoB-verified AI explanations and cited PoE 2 research when you want deeper answers."*

---

## 2. Target User Groups & Primary Focus (Phase 7.2)

| User Group | Core Pain Point | Priority in POETool |
| :--- | :--- | :--- |
| **New & Returning PoE 2 Players (incl. Guildmates)** | Overwhelmed by PoB desktop; dying in maps without knowing why; unsure how to bridge gap to a guide build | **Primary Audience (D12)** — Plain-language verdicts, deterministic "Next best step", visual compare bars. |
| **Players Optimizing Existing Builds** | Have 5–20 Divines; want to know which gem, notable, or gear slot gives the best DPS/EHP per currency | **Primary Audience (P2–P4)** — Deterministic upgrade engine, sandbox, budget-aware ranking. |
| **League Starter Players** | Need a reliable progression path from campaign to endgame maps | **Secondary Audience (P3)** — Multi-stage leveling plans, `.build` in-game export (D9). |
| **Build Creators & Theorycrafters** | Want fast deep editing, full custom crafting, complex config theorycrafting | **Tertiary (P5+)** — Serve via exact PoB code round-trip + sandbox export first; full editors come later. |

---

## 3. Prioritized Feature Discovery & Evaluation (Phases 7.3–7.9)

### 3.1 Quick Wins (High Value, Small–Medium Effort)

| Feature | User Problem | Target User | Complexity | Dependencies | Priority | Suggested Approach |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Character Switcher & Re-import UX** | Trapped after loading a build (`BUG-001`) | All | Small | None | **P0** | Add "Change character" button on `CharacterPage` & `JourneyHeader` mirroring `TargetPage`. |
| **Full PoB Stat & Minion DPS Exposure** | Armour, Evasion, Spirit, FullDPS, and Minion DPS hidden (`CALC-003`) | All | Small | `host.lua`, `fromEngine.ts` | **P1** | Surface all 14+ `SUMMARY_KEYS`, dynamic `ResistMax` (`CALC-002`), and `Minion.TotalDPS`. |
| **PoB `<Config>` Transparency & Mismatch Banner** | Comparing builds with hidden config differences misleads players (`CALC-004`) | Optimizers, New Players | Small–Med | `host.lua:details()` | **P1** | Export active `configTab` flags; show warning pill on `TargetPage`/`PlanPage` when player vs target configs diverge. |
| **"Ask About This" Contextual Triggers** | Players want to ask *"Why does this build use this item/gem/notable?"* without typing full context | All | Small | `AskPanel`, `GearPage`, `SkillsPage`, `TreePage` | **P2** | Add a subtle "Explain" button on item cards, skill groups, and tree tooltips that pre-fills `AskPanel` with structured entity context. |

### 3.2 Core Product Features (Foundation of v0.2–v0.3)

| Feature | User Problem | Target User | Complexity | Dependencies | Priority | Suggested Approach |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Deterministic Upgrade Engine ("Next Best Step")** | Non-AI users get no ranked plan (`UX-002`); free AI models struggle to pick from 200 raw options (`AI-002`) | Primary (All) | Medium | `PERF-002` (`whatif_batch`), `BUG-004`/`006`/`007` | **P1** | Measure reachable notables, compatible supports, and target gear swaps via PoB2 in ~1–2 s; rank by goal preset ("Survive bosses", "More DPS", "Balanced") with hard resistance-cap constraints (D2, D13). |
| **Real PoB Sandbox & Exportable Change Stack** | Multi-step checkboxes use fake linear math (`CALC-001`); players can't export modified builds | All | Medium | `BUILD-001`, `host.lua` `apply_changes` | **P1** | Represent sandbox as `Base PoB + Ordered Actions[]`; recalculate cumulatively in PoB2; export exact PoB code (D4) while never mutating original. |
| **Tiered Diagnostics & Real Stat Breakdowns** | Real builds lack stat breakdowns (`UX-002`); players can't tell why they're dying | New Players | Medium | `CALC-002`, `CALC-003`, `host.lua` | **P1** | Extract top defensive/offensive breakdown contributors from PoB2; tier diagnostics into **Confirmed** (PoB math), **Likely** (vs target/level benchmark), and **Potential** (AI hypothesis). |
| **IndexedDB Build Library & Snapshot History** | Single-slot `localStorage` (`ARCH-001`) prevents saving progression, multiple characters, or comparisons | All | Medium | `BUILD-001` | **P2** | Store versioned build snapshots, targets, sandboxes, and AI conversations in IndexedDB (D5) with JSON backup export/import. |
| **In-Game `.build` Planner Export (D9)** | Players have to alt-tab constantly to follow their plan in PoE 2 | All | Medium | PoB2 ID mapping verification | **P2** | Export target/plan passives, gems, and notes in GGG's documented `.build` v1 JSON format for download/upload (never write game files). |

### 3.3 AI-Powered & Research Features

| Feature | User Problem | Target User | Complexity | Dependencies | Priority | Suggested Approach |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Structured PoE 2 Game-Data Layer (from PoB2)** | AI hallucinates PoE 1 rules or outdated PoE 2 item/skill text (`AI-005`) | All | Medium | `tools/pipeline/`, `pob2.version` | **P2** | Extract searchable JSON catalog of PoE 2 skills, supports, uniques, bases, and keystones directly from `vendor/pob2/src/Data/` at build time (always patch-synced). |
| **Citation-Backed PoE 2 Research Assistant** | Players don't know if a mechanic still works after a patch or where to look (`AI-005`) | All | Large | Stateless `api.ritzcar.dev` Worker, Patch index | **P2** | Integrate official GGG patch notes + `poe2wiki.net` (MediaWiki API, CC attribution) via caching edge proxy; attach `{ sourceType, url, publishedAt, patchTag }` and warn on pre-patch sources. |
| **Budget-Aware Upgrade Advisor (poe.ninja Economy)** | *"I have 5 Divines, what should I upgrade first?"* fails without real prices | Optimizers | Large | `api.ritzcar.dev` price cache (D7, D8), Upgrade Engine | **P2** | Cache `poe.ninja` public economy API hourly; rank unique/gem upgrades by **PoB gain per Divine/Exalt** + generate official PoE 2 trade-site links (D8). |
| **Multi-Turn Build Conversation & Optional Deep Mode** | Single-turn Q&A loses context and can't self-correct (`AI-002`) | Optimizers | Medium | IndexedDB (`ARCH-001`), `BUILD-001` | **P2** | Persist multi-turn history per build revision; keep 1-request default for free tier (D3) and add opt-in bounded tool-calling for paid models. |

### 3.4 Build Discovery & Long-Term Opportunities

| Feature | User Problem | Complexity | Dependencies | Priority | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Guild / Community Curated Build Library + `pobb.in` Import** | Build discovery is blocked until poe.ninja approves ladder access (D8) | Medium | `pobb.in` terms check or static curated JSON | **P2** | Unblocks "Discover a build" immediately without scraping; lets guildmates share curated 1.0 starters and compare builds. |
| **PoE 2 Build Analytics & Archetype Explorer** | poe.ninja-style skill/item/ascendancy popularity & trends | Very Large | Permitted ladder data source (GGG OAuth / poe.ninja approval) | **P3** | Strategically valuable long-term, but **legally blocked today** (D8, D11). Prepare schema/UI only after permission is secured. |
| **Interactive Tree / Gear / Gem / Config Editors (P5)** | Full PoB replacement in the browser | Very Large | Sandbox (D4), Upgrade Engine | **P3** | Defer until P2–P4 are proven; sandbox + PoB export covers 80% of planning needs at 20% of complexity. |

---

## 4. Integrated Product Experience Assessment (Phase 8)

Tracing the ideal unified PoE 2 journey against the current codebase reveals **6 broken links** between the three pillars (Discovery/Analytics, PoB Calculation, AI/Research):

```mermaid
flowchart LR
    D["1. Discover Build\n❌ Blocked (Stub)"] -.-> A["2. Inspect & Analyze\n⚠️ Missing Config/Breakdowns"]
    A -->|"❌ Deep links broken (BUG-002)"| P["3. Compare & Plan\n⚠️ No deterministic rank"]
    P -->|"❌ No click-to-ask"| AI["4. AI & Research\n⚠️ Single-turn, no citations"]
    AI -->|"❌ Linear math (CALC-001)"| S["5. Validate & Approve\n⚠️ Single-step only, no export"]
    S -->|"❌ Reload wipes done (BUG-003)"| T["6. Save & Track\n❌ Single localStorage slot"]
```

### Concrete Architectural Bridges Needed for Cohesion
1. **Unified `BuildSnapshot` & `BuildRevision` model (`BUILD-001`):** Every page (`Character`, `Target`, `Plan`, `Tree`, `Gear`, `Skills`, `AskPanel`) must read from the same revision-stamped snapshot including full stats, `<Config>`, and sandbox changes.
2. **One Action Pipeline (`BuildAction`):** Deterministic upgrade engine, `DiffPlan`, and AI suggestions should all emit the **exact same typed `BuildAction` schema**, evaluated by the **exact same PoB `whatif` / sandbox engine**, and rendered by the **exact same `StepPlate`** with clear provenance badges (`PoB Verified`, `Game Data`, `Cited Source`, `AI Explanation`).
3. **Contextual AI Entry Points:** Every item card, skill group, passive node, and diagnostic problem should have a 1-click "Why?" / "How to fix?" trigger that opens `AskPanel` pre-bound to that entity—turning AI from a separate box into an integrated companion.
4. **Closed-Loop Progression:** Discover/Import → Compare → Deterministic Rank + AI Explain → PoB Sandbox Preview → Approve & Export (PoB code or `.build` file) → Save snapshot in IndexedDB → Re-import updated character (`BUG-001` fixed) to see progression over time.
