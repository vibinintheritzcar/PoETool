# Competitive analysis

**Evidence boundary.** This audit checked the pinned [PoB2 README and source](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/v0.23.1),
including Build, PassiveSpec, SkillsTab and the calculation bridge. The
[Community Fork homepage](https://pathofbuilding.community/) covers the wider
project. PoE 2 equivalent-build validation uses the PoE 2 edition.

Cloud egress rejected direct browsing of poe.ninja and the Community Fork homepage.
Poe.ninja ratings use the owner's captured [Dawn of the Hunt post](https://poe.ninja/posts/dawn-of-the-hunt),
the repository's prior sourced review and its [API reference](https://poe.ninja/docs/api).
Filter details, dataset coverage and update intervals still need a live check. Ratings
describe benchmark capabilities in their respective scope.

| Feature | POETool at baseline | Path of Building | poe.ninja | Recommended action |
|---|---|---|---|---|
| Creation, editing and configuration | Missing. Import or example is required. | Complete. Multiple specs, items, gems and configurable combat assumptions. | Not applicable to ladder browsing. Its separate planner is outside the live check. | Keep PoB as editor. Show configuration context before adding an editor. |
| Character and build import | Partially implemented. Pasted code with a no-install guide, fragile restore. | Complete. PoB share codes and supported imports. | Complete for approved OAuth account/character browsing in its post. | Harden restore and codes. Recheck account flow with owner at 1.0. |
| Export and sharing | Partially implemented. Copy imported code. No profile archive or game-plan file. | Complete. Share code and editable builds. | Partially verified. Character exports are documented in the captured sources. | Preserve lossless code handoff. Profile archives before experimental game export. |
| Profiles and alternatives | Partially implemented. Named local character and target pairs. | Complete for full saved, editable builds with item, skill and tree variants. | Partially verified. Account character lists and historical character snapshots. | Keep simple local profiles. Add sandbox variants after correctness. |
| Build comparison | Partially implemented. Stat, gear, gem and passive diffs. Broken combined plan numbers. | Complete for recalculating controlled build edits, gear and skills. | Partially implemented for reference character and population comparison. | Fix real stats and compare within explicit assumptions. |
| Tree visualization and search | Partially implemented. Pixi tree with zoom, search and links. One latest catalog. | Complete. Allocation, ascendancies, mastery/jewel effects, node deltas and spec tools. | Partially verified. Build trees and popularity are observed from public review. | Add version-aware selection then measured passive decisions. |
| Passive specs, masteries, jewels and points | Partially implemented. Engine calculates imported selections. Editing and transparent point budgets are absent. | Complete for supported game version. | Partially implemented as public build views/aggregation. | Show version and point cost. Leave full editing to PoB. |
| Skills, gems, level, quality and support | Partially implemented. Group display and bounded support what-if. | Complete. Skills, supports, auras, buffs, minions and skill interactions. | Partially implemented as character and aggregate gem data. | Improve support-swap explanations and gem diff detail. |
| Equipment, affixes and upgrades | Partially implemented. Read-only equipment and measured rare-item suggestions. | Complete. Searchable uniques, templates, modifier crafting, item comparisons and trade handoffs. | Complete for popularity and price browsing within supported datasets. | Show verified target swaps and item assumptions before a generator. |
| Offensive calculations | Partially implemented. Headline DPS from PoB. Detailed breakdown and comparison config absent. | Complete for supported modifiers and game data. DPS, speed, crit, conversion, DoT, minions and conditions. | Not applicable as a full editable calculator. | Keep upstream engine. Test under equivalent skill/config assumptions. |
| Defensive calculations | Partially implemented. Life, ES, mana, EHP and resistances shown. Custom caps and detailed armour/evasion/block omitted. | Complete within game/version support, with breakdowns and conditions. | Partially implemented as build statistics. | Use actual caps and explain EHP/conditions in stages. |
| Patch freshness | Partially implemented. Pinned latest stable tag at audit time, manual update. | Complete for published desktop releases and updater. | Partially verified. League-ready data mentioned in its post. Live latency unverified. | Scheduled read-only release notice and compatibility tests. |
| Build search, ranking and filters | Missing. Users paste a target and can use an external guide. | Not applicable as a public ladder dataset. | Complete benchmark scope. Ladder, archetypes and league/class/skill filtering in sourced reviews. | Link to discovery already available. Seek permitted data before indexing. |
| Popularity and analytics | Missing. No ladder or population data. | Not applicable. | Complete benchmark scope. Skill, ascendancy, tree, equipment and gem breakdowns. | Defer. Useful once evidence and access exist. |
| Economy and history | Missing. Official trade links only. | Partially implemented as build and trade-related tooling. | Complete benchmark scope. Prices, currencies and league-relative historical data. | Use public economy data only, with freshness and league shown. |
| Presentation | Partially implemented. Guided steps, comparable bars, plain terms. No rankings, charts or discovery filters. | Complete for detailed calculations and editable build views. | Complete for discovery charts, tables, filters and profiles. | Add only visuals that answer a player decision, then test keyboard access. |
| No-key measured next step | Missing for real builds. Sample is scripted and AI is optional. | Partially implemented as expert-driven comparisons and node power. | Not applicable to personalized recalculation. | Highest-value differentiator after accuracy and recovery. |

PoETool can offer a small measured next step for the player's own build, with a direct
handoff to PoB for deep editing and poe.ninja for discovery. That is the strongest
near-term use of the already-verified engine.

## Verified changes after Pass 2

| Capability | Updated POETool status | Evidence |
|---|---|---|
| Character import and restore | Complete for the audited pasted-code and retry path | Unknown versions leave the current build intact. An aborted asset download preserves the stored code and progress. |
| Build comparison | Partially implemented | Real numbers use the original build or one measured swap. Mixed tree versions suppress passive comparisons. Deep configuration and editing remain on the roadmap. |
| No-key next step | Complete for the first bounded passive workflow | Golden Infernalist produced three options for each goal. Gems, equipment and combined plans remain further work. |
| Defenses and startup | Partially implemented | PoB-derived resistance gaps and demand-loaded tree and lab passed local checks. More defensive details and comprehensive accessibility testing remain open. |
| Discovery and freshness | Partially implemented | A poe.ninja handoff and daily stable-release check are in place. The audit does not establish live data availability or add a population index. |
