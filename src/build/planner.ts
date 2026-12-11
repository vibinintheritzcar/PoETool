// The game's own build planner files (D20). Path of Exile 2 1.0 has a build planner; guide sites
// such as Mobalytics offer a guide as a set of `.build` files (one per stage, often in a zip) to put
// in Documents\My Games\Path of Exile 2\BuildPlanner. Each file is JSON:
//
//   { "name": "lvl 40 - (1.0 Tactician/Gemling) Lightni", "author", "link", "ascendancy": "Mercenary1",
//     "passives": [{ "id": "projectiles18" }…], "skills": [{ "id": "Metadata/Items/Gems/SkillGem…",
//     "support_skills": [{ "id": … }] }], "inventory_slots": [{ "inventory_id": "Weapon1",
//     "additional_text": "Sturdy Crossbow\n1. Adds 1 to 20 Lightning Damage…", "level_interval": [10, 100] }] }
//
// Passives are named as the game names them; GGG's tree export has those names (tree-ids.json).
// The files become a PoB code like a maxroll planner does, so the rest of the app reads them as any guide.
import type { Tree } from "./compare.ts";
import { ascendancyOf, encodePobCode } from "./maxroll.ts";
import { levelFromTitle, PobError } from "./pob.ts";

export interface PlannerFile {
  name?: string;
  author?: string;
  link?: string;
  ascendancy?: string;
  passives?: { id: string }[];
  skills?: { id: string; support_skills?: { id: string }[] }[];
  inventory_slots?: { inventory_id: string; additional_text?: string; level_interval?: number[] }[];
}

export interface TreeIds {
  version: string;
  /** The game's passive names -> the tree's passive numbers. */
  passives: Record<string, number>;
  /** "Mercenary1" -> [class, ascendancy]. */
  ascendancies?: Record<string, [string, string]>;
}

/** Does this text look like a build planner file? */
export function isPlannerFile(text: string): boolean {
  const t = text.trimStart();
  return t.startsWith("{") && /"passives"\s*:/.test(t) && /"ascendancy"\s*:|"inventory_slots"\s*:|"skills"\s*:/.test(t);
}

export function readPlannerFile(text: string, fileName = "build"): PlannerFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new PobError(`${fileName} isn't a build planner file.`);
  }
  if (!data || typeof data !== "object" || !Array.isArray((data as PlannerFile).passives)) throw new PobError(`${fileName} isn't a build planner file.`);
  return data as PlannerFile;
}

const SLOT: Record<string, string> = {
  Weapon1: "Weapon 1",
  Offhand1: "Weapon 2",
  Weapon2: "Weapon 2",
  Helm1: "Helmet",
  BodyArmour1: "Body Armour",
  Gloves1: "Gloves",
  Boots1: "Boots",
  Amulet1: "Amulet",
  Belt1: "Belt",
  Ring1: "Ring 1",
  Ring2: "Ring 2",
  Flask1: "Flask 1",
  Flask2: "Flask 2",
  Charm1: "Charm 1",
  Charm2: "Charm 2",
  Charm3: "Charm 3",
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const gemKey = (id: string) => id.split("/").pop() ?? id;

/** The guide's name: what most file names share in brackets, "(1.0 Tactician/Gemling)". */
export function sharedName(names: string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const n of names) for (const m of n.matchAll(/\(([^()]{4,})\)/g)) counts.set(m[1].trim(), (counts.get(m[1].trim()) ?? 0) + 1);
  const best = [...counts].sort((a, b) => b[1] - a[1])[0];
  return best && (best[1] >= 2 || names.length === 1) ? best[0] : undefined;
}

/** A stage title without the guide's name: "lvl 40 - (1.0 Tactician/Gemling) Lightni" -> "lvl 40". */
export function stageTitle(name: string, guide?: string): string {
  let t = name;
  if (guide) {
    // The game cuts names at about 40 characters, so the guide's name may be cut short too.
    const i = t.indexOf(`(${guide.slice(0, Math.min(guide.length, 6))}`);
    if (i >= 0) t = t.slice(0, i);
  }
  t = t.replace(/[\s\-–~:]+$/, "").trim();
  // An unclosed bracket left by the cut: "Act 2 (lvl 15" -> "Act 2 lvl 15".
  if ((t.match(/\(/g)?.length ?? 0) > (t.match(/\)/g)?.length ?? 0)) t = t.replace(/\((?![^(]*\))/, "").replace(/\s+/g, " ");
  return t || name;
}

/** The level a stage is for: "lvl 40" -> 40, "52-55" -> 52, "Act 3 start Level 30~" -> 30, "46 Respec…" -> 46. */
export function stageLevel(title: string): number | undefined {
  const t = title.toLowerCase();
  const named = /\b(?:level|lvl|lv)\.?\s*(\d{1,3})/.exec(t);
  const noAct = t.replace(/\bact\s*\d\b/g, " ");
  if (named) return Number(named[1]);
  const range = /\b(\d{1,3})\s*[-–]\s*(\d{1,3})\b/.exec(noAct);
  if (range && Number(range[1]) <= 100) return Number(range[1]);
  return levelFromTitle(title);
}

/**
 * The files list passives about in the order the guide takes them, but a few come before the
 * passive that leads to them. Each such one waits until it can be reached. `ok` is false when some
 * can't be reached at all: more than a few (a file that lists a passive nothing leads to) and the
 * order isn't trusted.
 */
export function repairOrder(ids: number[], tree: Tree): { order: number[]; ok: boolean } {
  const have = new Set<number>();
  const order: number[] = [];
  const linked = (a: number, b: number) => !!tree[a]?.[4]?.includes(b) || !!tree[b]?.[4]?.includes(a);
  // Class starts and ascendancy starts are always there to build from.
  const root = (l: number) => tree[l]?.[1] === "c" || tree[l]?.[1] === "x";
  const reachable = (id: number) => (tree[id]?.[4] ?? []).some(root) || [...have].some((h) => linked(h, id));
  let waiting: number[] = [];
  const take = (id: number) => {
    have.add(id);
    order.push(id);
    // Anything waiting that this one reaches comes next, in its listed order.
    for (let again = true; again; ) {
      again = false;
      for (const w of waiting) {
        if (reachable(w)) {
          waiting = waiting.filter((x) => x !== w);
          have.add(w);
          order.push(w);
          again = true;
          break;
        }
      }
    }
  };
  for (const id of ids) {
    if (!tree[id]) continue;
    if (reachable(id)) take(id);
    else waiting.push(id);
  }
  return { order: [...order, ...waiting], ok: waiting.length <= Math.max(4, Math.floor(ids.length / 10)) };
}

export interface PlannerInput {
  fileName: string;
  data: PlannerFile;
}

/** The files as PoB XML: one tree, skill set and item set per file, ordered by level. */
export function plannerFilesToXml(
  files: PlannerInput[],
  ids: TreeIds,
  gemNames: Record<string, string>,
  tree: Tree,
  utility: ReadonlySet<string> = new Set(),
): { xml: string; source: string; title: string; unknown: number } {
  if (!files.length) throw new PobError("There are no build planner files in that.");
  const guide = sharedName(files.map((f) => f.data.name ?? f.fileName));
  let unknown = 0;
  const stages = files
    .map((f, order) => {
      const title = stageTitle(f.data.name ?? f.fileName.replace(/\.build$/i, ""), guide);
      const nodes: number[] = [];
      for (const p of f.data.passives ?? []) {
        const id = ids.passives[p.id];
        if (id === undefined || !tree[id]) unknown++;
        else if (!nodes.includes(id)) nodes.push(id);
      }
      const groups = (f.data.skills ?? [])
        .map((s) => [s.id, ...(s.support_skills ?? []).map((x) => x.id)].map((id) => ({ id, name: gemNames[gemKey(id)] })).filter((g) => g.name))
        .filter((g) => g.length);
      const gear = (f.data.inventory_slots ?? [])
        .map((s) => {
          const lines = (s.additional_text ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          const base = lines.shift();
          const slot = SLOT[s.inventory_id];
          return base && slot ? { slot, base, mods: lines.map((l) => l.replace(/^\d+\.\s*/, "")) } : undefined;
        })
        .filter((g) => g !== undefined);
      return { order, title, level: stageLevel(title), nodes, groups, gear, data: f.data, inOrder: false };
    })
    .sort((a, b) => (a.level ?? 999) - (b.level ?? 999) || a.order - b.order);
  // Unique titles: PoB pairs trees, skill sets and item sets by title.
  const seen = new Map<string, number>();
  for (const s of stages) {
    const n = (seen.get(s.title) ?? 0) + 1;
    seen.set(s.title, n);
    if (n > 1) s.title = `${s.title} (${n})`;
  }
  if (!stages.some((s) => s.nodes.length)) throw new PobError("None of those passives are on the current tree. Are the files for this patch?");

  const ascId = files.map((f) => f.data.ascendancy).find(Boolean);
  const asc = ascId && ids.ascendancies?.[ascId] ? { className: ids.ascendancies[ascId][0], ascendancy: ids.ascendancies[ascId][1] } : ascendancyOf(ascId);
  for (const s of stages) {
    const r = repairOrder(s.nodes, tree);
    s.nodes = r.order;
    s.inOrder = r.ok;
  }
  const ordered = stages.every((s) => s.inOrder);
  const lastWithGems = Math.max(0, stages.findLastIndex((s) => s.groups.length));
  const title = guide ?? stages[0].data.name ?? "Build planner guide";
  // Main skill: the one the guide is named after, else the most supported one that isn't a buff or aura.
  const groups = stages[lastWithGems]?.groups ?? [];
  let main = groups.findIndex((g) => title.toLowerCase().includes(g[0].name.toLowerCase()));
  if (main < 0) {
    groups.forEach((g, i) => {
      if (utility.has(g[0].name)) return;
      if (main < 0 || g.length > groups[main].length) main = i;
    });
  }
  const link = files.map((f) => f.data.link).find((l) => l && /^https:\/\//.test(l));
  const author = files.map((f) => f.data.author).find(Boolean);
  const source = link ?? "Game build planner files";
  const notes = [
    `${title}${author ? ` by ${author}` : ""}, from the game's build planner files${link ? `: ${link}` : ""}`,
    "",
    ...stages.map((s) => `${s.title}: ${s.groups.map((g) => g.map((x) => x.name).join(" + ")).join(" | ") || "no gems listed"}`),
  ].join("\n");

  let itemId = 0;
  const items: string[] = [];
  const itemSets = stages.map((s, i) => {
    const slots = s.gear.map((g) => {
      itemId++;
      items.push(`<Item id="${itemId}">${esc(["Rarity: MAGIC", g.base, ...g.mods].join("\n"))}</Item>`);
      return `<Slot name="${esc(g.slot)}" itemId="${itemId}"/>`;
    });
    return `<ItemSet id="${i + 1}" title="${esc(s.title)}">${slots.join("")}</ItemSet>`;
  });
  const gemXml = (g: { id: string; name: string }) => `<Gem nameSpec="${esc(g.name)}" gemId="${esc(g.id)}" level="1" quality="0" enabled="true"/>`;
  const xml = `<PathOfBuilding2>
<Build className="${esc(asc.className ?? "")}" ascendClassName="${esc(asc.ascendancy ?? "None")}" level="${stages[0].level ?? 1}" mainSocketGroup="${Math.max(main, 0) + 1}"/>
<Tree activeSpec="1"${ordered ? ' ordered="true"' : ""}>${stages
    .map((s) => `<Spec title="${esc(s.title)}" treeVersion="${esc(ids.version)}" nodes="${s.nodes.join(",")}"${s.level !== undefined ? ` ecLevel="${s.level}"` : ""}/>`)
    .join("")}</Tree>
<Skills activeSkillSet="${lastWithGems + 1}">${stages.map((s, i) => `<SkillSet id="${i + 1}" title="${esc(s.title)}">${s.groups.map((g) => `<Skill enabled="true">${g.map(gemXml).join("")}</Skill>`).join("")}</SkillSet>`).join("")}</Skills>
<Items>${items.join("")}${itemSets.join("")}</Items>
<Notes>${esc(notes)}</Notes>
</PathOfBuilding2>`;
  return { xml, source, title, unknown };
}

/** A PoB code from the player's build planner files. */
export async function codeFromPlannerFiles(
  files: { name: string; text: string }[],
  load: { ids: () => Promise<TreeIds>; tree: () => Promise<{ nodes: Tree }>; gemNames: () => Promise<{ ids: Record<string, string>; utility?: string[] }> },
): Promise<{ code: string; source: string; title: string; unknown: number }> {
  const inputs = files.filter((f) => isPlannerFile(f.text)).map((f) => ({ fileName: f.name.split(/[\\/]/).pop() ?? f.name, data: readPlannerFile(f.text, f.name) }));
  if (!inputs.length) throw new PobError("Those aren't the game's build planner files (.build).");
  const [ids, tree, gems] = await Promise.all([load.ids(), load.tree(), load.gemNames()]);
  const out = plannerFilesToXml(inputs, ids, gems.ids, tree.nodes, new Set(gems.utility ?? []));
  return { code: await encodePobCode(out.xml), source: out.source, title: out.title, unknown: out.unknown };
}
