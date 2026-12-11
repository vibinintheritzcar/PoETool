// What the AI can look up or change. Each tool returns text for the model and, where it helps, a
// card for the chat to show (a tooltip, a price, a link), so answers aren't walls of text.
import { findAscendancy, formatPatch, loadAscendancies } from "../ascendancies/data.ts";
import { describe, getCharacter, updateCharacter, type Character } from "../character/store.ts";
import { findGem, loadAugments, loadGem, loadGems, loadItems } from "../data/gameData.ts";
import { diffStage, progressFromBuild } from "../build/compare.ts";
import { buildFromCode, loadTree } from "../build/load.ts";
import { mainSkill, stageForLevel } from "../build/pob.ts";
import { getBuildState } from "../build/store.ts";
import { buildGraph, type TreeData } from "../tree/graph.ts";
import { describeTree } from "../tree/describe.ts";
import { describePassiveLookup, lookupPassive } from "../tree/lookup.ts";
import { getTreeState } from "../tree/store.ts";
import { formatPrice, priceFor, tradeLeague, type PriceAnswer } from "../data/prices.ts";
import { loadWikiUniques, readWiki, searchWiki, wikiSnapshotDate, type WikiUnique } from "../data/wikiSnapshot.ts";
import { plainText } from "../items/markup.ts";
import { tradeUrl } from "../items/trade.ts";
import type { ToolSpec } from "./openrouter.ts";

export type Card =
  | { kind: "gem"; name: string; level: number }
  | { kind: "base"; name: string }
  | { kind: "prices"; prices: PriceAnswer[] }
  | { kind: "trade"; url: string; label: string }
  | { kind: "wiki"; title: string; url: string }
  | { kind: "unique"; name: string };

export interface ToolResult {
  text: string;
  cards?: Card[];
}

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required });
const str = (description: string) => ({ type: "string", description });

export const TOOL_SPECS: ToolSpec[] = [
  {
    type: "function",
    function: {
      name: "update_character",
      description:
        "Save what you learn about the player's character (from what they say or a screenshot). Only include fields you're sure of. An empty string clears a field.",
      parameters: obj({
        name: str("Character name"),
        class: str("Base class, e.g. Witch, Warrior, Ranger, Monk, Mercenary, Sorceress, Huntress, Druid"),
        ascendancy: str("Ascendancy, e.g. Infernalist"),
        level: { type: "integer", description: "Character level 1-100" },
        progress: str("Where they are, e.g. 'Act 3', 'Interlude', 'Maps tier 12'"),
        skills: { type: "array", items: { type: "string" }, description: "Main skill gems in use" },
        goal: str("What they want to achieve"),
        notes: str("Anything else useful: weak spots, budget, guide they follow"),
      }),
    },
  },
  {
    type: "function",
    function: {
      name: "price_check",
      description:
        "Current trade prices from poe.ninja for currency, runes, soul cores, essences, omens, fragments, uncut and lineage gems, and uniques. Not for rare items: those have no market price.",
      parameters: obj({ names: { type: "array", items: { type: "string" }, description: "Exact item names" } }, ["names"]),
    },
  },
  {
    type: "function",
    function: {
      name: "search_wiki",
      description: "Search the PoE2 wiki. Use it for mechanics, quests, bosses, areas and anything you aren't sure about. Then read_wiki the best page.",
      parameters: obj({ query: str("Search words") }, ["query"]),
    },
  },
  {
    type: "function",
    function: {
      name: "read_wiki",
      description: "Read a PoE2 wiki page's text by its exact title (from search_wiki). Long pages (patch notes) are cut short: set find to get only the lines that mention a topic.",
      parameters: obj({ title: str("Page title"), find: str("Only the lines mentioning these words, e.g. 'Point Blank' (optional)") }, ["title"]),
    },
  },
  {
    type: "function",
    function: {
      name: "lookup_gem",
      description: "A skill, spirit or support gem from the game data: tags, description and its stats at a level. Shows the player its tooltip.",
      parameters: obj({ name: str("Gem name"), level: { type: "integer", description: "Gem level, default 1" } }, ["name"]),
    },
  },
  {
    type: "function",
    function: {
      name: "lookup_item",
      description:
        "A base type, unique name, rune or soul core from the game data: class, requirements, properties, implicits or socket effects. Shows the player its tooltip when it's a base type.",
      parameters: obj({ name: str("Item name") }, ["name"]),
    },
  },
  {
    type: "function",
    function: {
      name: "trade_link",
      description: "Give the player a button that opens the official trade site searching for an item.",
      parameters: obj({ name: str("Unique name, if it's a unique"), type: str("Base type or stackable item name") }, ["type"]),
    },
  },
  {
    type: "function",
    function: {
      name: "guide_step",
      description:
        "The build guide the player follows (pasted on the Build tab): the current stage's gems, the passives to take next and the gear, checked against what the player has. Use it for 'what next' questions about their build.",
      parameters: obj({}, []),
    },
  },
  {
    type: "function",
    function: {
      name: "lookup_ascendancy",
      description:
        "Current-patch PoE2 ascendancy trees and what changed from the previous patch (new ascendancies, reworked notables with before/after stats, and removed notables). Omit name to list all ascendancies and which ones were updated.",
      parameters: obj({ name: str("Ascendancy or base class name, e.g. 'Blood Mage' or 'Martial Artist' (optional)") }),
    },
  },
  {
    type: "function",
    function: {
      name: "lookup_passive",
      description:
        "Find passive skill tree nodes (keystones, notables, sockets, ascendancy passives) by name or stat words in the current patch's tree, from GGG's own data. Says when a node was removed or changed since the previous patch.",
      parameters: obj({ query: str("Node name or stat words, e.g. 'Point Blank' or 'projectile damage'") }, ["query"]),
    },
  },
  {
    type: "function",
    function: {
      name: "passive_tree",
      description:
        "The player's active passive tree loadout from the Tree tab: class, ascendancy, points spent, keystones, notables and stat totals, plus how it differs from another saved loadout (the one they picked to compare, or compare_with).",
      parameters: obj({ compare_with: str("Name of another saved loadout to compare against (optional)") }),
    },
  },
];

type Args = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");

const handlers: Record<string, (args: Args) => Promise<ToolResult>> = {
  async update_character(args) {
    const change: Partial<Character> = {};
    for (const k of ["name", "class", "ascendancy", "progress", "goal", "notes"] as const) if (typeof args[k] === "string") change[k] = s(args[k]);
    if (args.level !== undefined) change.level = Number(args.level);
    if (Array.isArray(args.skills)) change.skills = args.skills.map(String);
    const c = updateCharacter(change);
    return { text: `Saved. Character now: ${describe(c)}` };
  },

  async price_check(args) {
    const names = (Array.isArray(args.names) ? args.names : [args.names]).map(String).slice(0, 12);
    const found = await priceFor(names);
    const missing = names.filter((n) => !found.some((f) => f.name.toLowerCase() === n.toLowerCase()));
    const lines = found.map(
      (p) =>
        `${p.name}: ${formatPrice(p)} (${p.divine} divine = ${p.exalted} exalted), ${p.league}${p.lastLeague ? " (last league; no league is running now)" : ""}${p.thin ? ", few listings so unreliable" : ""}${p.change !== undefined ? `, ${Math.round(p.change)}% over 7 days` : ""}`,
    );
    if (missing.length) lines.push(`No price for: ${missing.join(", ")} (rare items, very cheap items and misspelt names have none).`);
    return { text: lines.join("\n"), cards: found.length ? [{ kind: "prices", prices: found }] : undefined };
  },

  async search_wiki(args) {
    const results = await searchWiki(s(args.query).slice(0, 200));
    return { text: results.length ? results.map((r) => `${r.title}: ${r.summary}`).join("\n") : `No matching pages in the PoE2 wiki snapshot dated ${await wikiSnapshotDate()}. Try another search or a relevant game data tool. If you still cannot verify the fact, say what you could not verify and give the snapshot date.` };
  },

  async read_wiki(args) {
    const p = await readWiki(s(args.title).slice(0, 200), s(args.find).slice(0, 80) || undefined);
    if (!p) return { text: `That page is missing from the PoE2 wiki snapshot dated ${await wikiSnapshotDate()}. Try search_wiki for the exact title. If you still cannot verify the fact, say what you could not verify and give the snapshot date.` };
    return {
      text: `${p.title} (${p.url}, copy from ${p.built})\n${p.text}${p.truncated ? "\n[page shortened]" : ""}`,
      cards: [{ kind: "wiki", title: p.title, url: p.url }],
    };
  },

  async lookup_gem(args) {
    const found = findGem(await loadGems(), s(args.name));
    if (!found) return { text: `No gem called "${s(args.name)}" in the game data.` };
    const [name, gem] = found;
    const detail = await loadGem(gem.id);
    const level = Math.max(1, Math.round(Number(args.level) || 1));
    const lines = (detail.sets ?? []).flatMap((set) => [...(set.static ?? []), ...(set.levels?.[String(level)] ?? set.levels?.["1"] ?? [])]);
    const cost = detail.levels?.[String(level)]?.cost;
    return {
      text: [
        `${name} (${gem.type} gem; tags: ${gem.tags?.join(", ") || "none"})`,
        plainText(detail.support ?? detail.description ?? ""),
        cost && `Cost at level ${level}: ${Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(", ")}`,
        `Stats at level ${level}:`,
        ...lines.map((l) => `- ${plainText(l)}`),
      ]
        .filter(Boolean)
        .join("\n"),
      cards: [{ kind: "gem", name, level }],
    };
  },

  async lookup_item(args) {
    const name = s(args.name);
    const data = await loadItems();
    const ci = (rec: Record<string, unknown>) => Object.keys(rec).find((k) => k.toLowerCase() === name.toLowerCase());
    const baseName = ci(data.bases);
    if (baseName) {
      const b = data.bases[baseName];
      const augments = await loadAugments();
      const aug = augments[baseName];
      return {
        text: [
          `${baseName}: ${data.classes[b.c] ?? b.c}`,
          b.lvl && `Requires level ${b.lvl}`,
          b.props && `Properties: ${JSON.stringify(b.props)}`,
          b.implicits?.length && `Implicits: ${b.implicits.map(plainText).join("; ")}`,
          b.desc && plainText(b.desc),
          aug && `Socket effects: ${Object.entries(aug.effects).map(([k, v]) => `${k}: ${v.map(plainText).join(" ")}`).join(" | ")}`,
        ]
          .filter(Boolean)
          .join("\n"),
        cards: [{ kind: "base", name: baseName }],
      };
    }
    const uniqueName = ci(data.uniques);
    if (uniqueName) {
      const u = (await loadWikiUniques().catch(() => ({}) as Record<string, WikiUnique>))[uniqueName];
      if (!u) return { text: `${uniqueName} is a unique ${data.uniques[uniqueName].c}. Its stats aren't in our data: try read_wiki.` };
      return {
        text: [
          `${uniqueName}, unique ${u.base ?? data.uniques[uniqueName].c}${u.lvl ? `, level ${u.lvl}` : ""} (stats from the wiki; ranges are possible rolls)`,
          u.implicits?.length && `Implicits: ${u.implicits.join("; ")}`,
          u.explicits?.length && `Stats: ${u.explicits.join("; ")}`,
        ]
          .filter(Boolean)
          .join("\n"),
        cards: [{ kind: "unique", name: uniqueName }],
      };
    }
    return { text: `Nothing called "${name}" in the game data.` };
  },

  async guide_step() {
    const state = getBuildState();
    if (!state.guide) return { text: "The player hasn't pasted a guide on the Build tab yet. Suggest they paste their guide's PoB code or pobb.in link there." };
    const guide = await buildFromCode(state.guide.code);
    const own = state.own ? await buildFromCode(state.own.code).catch(() => undefined) : undefined;
    const tree = await loadTree()
      .then((t) => t.nodes)
      .catch(() => undefined);
    const i = Math.min(state.stage ?? stageForLevel(guide, getCharacter().level ?? own?.level), guide.stages.length - 1);
    const stage = guide.stages[i];
    const progress = own
      ? progressFromBuild(own)
      : {
          gems: new Set(state.ticks.filter((t) => t.startsWith("gem:")).map((t) => t.slice(4))),
          nodes: new Set(state.ticks.filter((t) => t.startsWith("node:")).map((t) => Number(t.slice(5)))),
        };
    const d = diffStage(stage, progress, tree);
    const lines = [
      `Guide: ${[guide.ascendancy, guide.className].filter(Boolean).join(" ")}, main skill ${guide.mainSkill ?? mainSkill(stage) ?? "unknown"}. Stages: ${guide.stages.map((s) => s.title).join(", ")}.`,
      `Current stage: "${stage.title}". ${own ? `Compared with the player's own PoB (level ${own.level}).` : "Compared with what the player ticked off (may be incomplete)."}`,
      `Skill groups: ${stage.skills
        .filter((g) => g.enabled && g.gems.length)
        .map((g) => g.gems.map((x) => `${x.name}${x.support ? "" : ` (lvl ${x.level})`}`).join(" + "))
        .join(" | ")}`,
      d.missingGems.length ? `Gems still to get: ${d.missingGems.map((g) => g.name).join(", ")}` : "The player has every gem for this stage.",
      `Passive points still to spend in this stage: ${d.pointsLeft}. Next notables and keystones (points to reach): ${d.nextPassives
        .slice(0, 8)
        .map((p) => `${p.name} (${p.kind}, ${p.points}): ${p.stats.join("; ")}`)
        .join(" | ") || "none"}`,
      d.ascendancy.length ? `Ascendancy still to take: ${d.ascendancy.map((p) => `${p.name}: ${p.stats.join("; ")}`).join(" | ")}` : "",
      stage.gear.length ? `Guide gear: ${stage.gear.map((g) => `${g.slot}: ${g.item.rarity === "Unique" ? `${g.item.name} (unique)` : `${g.item.rarity} ${g.item.baseType ?? g.item.name}`}`).join("; ")}` : "",
      guide.notes ? `Guide notes (start): ${guide.notes.slice(0, 1500)}` : "",
    ];
    return { text: lines.filter(Boolean).join("\n") };
  },

  async trade_link(args) {
    const league = await tradeLeague();
    const q = { name: s(args.name) || undefined, type: s(args.type) || undefined };
    const label = q.name ? `${q.name} on trade` : `${q.type} on trade`;
    return { text: `Gave the player a trade search button (${league}).`, cards: [{ kind: "trade", url: tradeUrl(league, q), label }] };
  },

  async passive_tree(args) {
    // The patch the player has the Tree tab on.
    const state = getTreeState();
    const tree = await loadTree(state.treeVersion);
    const newest = await loadTree();
    const asc = await loadAscendancies(tree.version === newest.version ? undefined : tree.version);
    const text = describeTree(buildGraph(tree as unknown as TreeData), asc.ascendancies, state, getCharacter().level, s(args.compare_with) || undefined);
    return { text: `Patch ${formatPatch(tree.version)} tree.\n${text}` };
  },

  async lookup_passive(args) {
    const newest = await loadTree();
    const prevVersion = newest.versions?.find((v) => v !== newest.version);
    const prev = prevVersion ? await loadTree(prevVersion).catch(() => undefined) : undefined;
    return {
      text: describePassiveLookup(lookupPassive(s(args.query).slice(0, 80), newest.nodes, prev && prev.version !== newest.version ? prev.nodes : undefined), formatPatch(newest.version), formatPatch(prevVersion)),
    };
  },

  async lookup_ascendancy(args) {
    const data = await loadAscendancies();
    const patch = formatPatch(data.version);
    const prev = formatPatch(data.prevVersion);
    const query = s(args.name);
    if (!query) {
      const lines = data.ascendancies.map(
        (a) =>
          `- ${a.name} (${a.className})${a.isNew ? ` [NEW in ${patch}]` : a.changedNotables ? ` [${a.changedNotables} updated in ${patch}]` : ""}`,
      );
      return { text: `PoE2 patch ${patch} ascendancies (${data.ascendancies.length} total, vs ${prev || "prior"}):\n${lines.join("\n")}` };
    }
    const tree = findAscendancy(data.ascendancies, query);
    if (!tree) {
      return {
        text: `No ascendancy matching "${query}". Available: ${data.ascendancies.map((a) => a.name).join(", ")}.`,
      };
    }
    const notables = tree.nodes.filter((n) => n.kind === "n");
    const lines = [
      `${tree.name} (${tree.className}, patch ${patch}${tree.isNew ? ", NEW ascendancy" : tree.changedNotables ? `, ${tree.changedNotables} notables updated vs ${prev}` : ""}):`,
      ...notables.map((n) => {
        const tag = n.change === "new" ? " [NEW]" : n.change === "reworked" ? " [REWORKED]" : "";
        const before = n.prevStats?.length ? ` (was in ${prev}: ${n.prevStats.join("; ")})` : "";
        return `- ${n.name}${tag}: ${n.stats.join("; ")}${before}`;
      }),
      ...(tree.removed?.length
        ? [`Removed in ${patch}: ${tree.removed.map((r) => `${r.name} (${r.stats.join("; ")})`).join(" | ")}`]
        : []),
    ];
    return { text: lines.join("\n") };
  },
};

export async function runTool(name: string, rawArgs: string): Promise<ToolResult> {
  const handler = handlers[name];
  if (!handler) return { text: `There's no tool called ${name}.` };
  let args: Args;
  try {
    args = rawArgs ? (JSON.parse(rawArgs) as Args) : {};
  } catch {
    return { text: "The tool's arguments weren't valid JSON." };
  }
  try {
    return await handler(args);
  } catch (e) {
    return { text: `The ${name} tool failed: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export const characterLine = () => describe(getCharacter());
