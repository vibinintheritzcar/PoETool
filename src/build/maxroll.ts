// Maxroll build guides (D12). A maxroll guide link or planner link becomes a Path of Building code,
// so the Build tab, the Tree import and the chat read it like any PoB code. The Worker fetches and
// trims the planner (worker/maxroll.ts); this file writes it as PoB's XML and encodes it.
//
// A planner has profiles (Campaign, Mapping, Endgame…), each with its passives in the order the
// guide takes them and its gems step by step (Act 1, Act 2…). A campaign profile with steps becomes
// one stage per step, its passives cut where the points run out at that act; other profiles become
// one stage each.
import type { Tree } from "./compare.ts";
import { levelFromTitle, PobError } from "./pob.ts";

export type PassiveOp = number | { add: number[] } | { remove: number[] } | { id: number; set: number };

export interface Planner {
  id: string;
  name: string;
  profiles: {
    name: string;
    ascendancy?: string;
    level?: number;
    passives: PassiveOp[];
    attributes?: Record<string, number>;
    steps: { name: string; groups: { id: string; level: number; quality: number }[][] }[];
  }[];
}

/** The game's ascendancy ids (GGG's tree export) -> class and ascendancy names. */
const ASCENDANCY: Record<string, [string, string]> = {
  Witch1: ["Witch", "Infernalist"],
  Witch2: ["Witch", "Blood Mage"],
  Witch3: ["Witch", "Lich"],
  Witch3b: ["Witch", "Abyssal Lich"],
  Ranger1: ["Ranger", "Deadeye"],
  Ranger3: ["Ranger", "Pathfinder"],
  Duelist1: ["Duelist", "Master at Arms"],
  Duelist2: ["Duelist", "Knight"],
  Shadow1: ["Shadow", "Assassin"],
  Shadow2: ["Shadow", "Infiltrator"],
  Warrior1: ["Warrior", "Titan"],
  Warrior2: ["Warrior", "Warbringer"],
  Warrior3: ["Warrior", "Smith of Kitava"],
  Sorceress1: ["Sorceress", "Stormweaver"],
  Sorceress2: ["Sorceress", "Chronomancer"],
  Sorceress3: ["Sorceress", "Disciple of Varashta"],
  Huntress1: ["Huntress", "Amazon"],
  Huntress2: ["Huntress", "Spirit Walker"],
  Huntress3: ["Huntress", "Ritualist"],
  Mercenary1: ["Mercenary", "Tactician"],
  Mercenary2: ["Mercenary", "Witchhunter"],
  Mercenary3: ["Mercenary", "Gemling Legionnaire"],
  Monk1: ["Monk", "Martial Artist"],
  Monk2: ["Monk", "Invoker"],
  Monk3: ["Monk", "Acolyte of Chayula"],
  Druid1: ["Druid", "Oracle"],
  Druid2: ["Druid", "Shaman"],
};

export function ascendancyOf(id: string | undefined): { className?: string; ascendancy?: string } {
  if (!id) return {};
  const known = ASCENDANCY[id];
  if (known) return { className: known[0], ascendancy: known[1] };
  const base = /^([A-Za-z]+?)\d/.exec(id)?.[1];
  return base ? { className: base } : {};
}

/** Maxroll links: a planner ("maxroll.gg/poe2/planner/<id>") or a guide page ("maxroll.gg/poe2/build-guides/<slug>"). */
export function maxrollLink(text: string): { planner: string } | { guide: string } | undefined {
  const planner = /maxroll\.gg\/poe2\/planner\/([a-z0-9]{6,12})/i.exec(text)?.[1];
  if (planner) return { planner };
  const guide = /maxroll\.gg\/poe2\/build-guides\/([a-z0-9][a-z0-9-]{2,100})/i.exec(text)?.[1];
  return guide ? { guide: guide.toLowerCase() } : undefined;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const gemKey = (id: string) => id.split("/").pop() ?? id;

/**
 * Replays a planner's passive changes: the nodes taken, in order, and which are weapon-set passives.
 * With `limit`, stops before the main tree (ascendancy nodes don't count) would pass that many points.
 */
export function replayPassives(ops: PassiveOp[], tree: Tree, limit = Infinity): { nodes: number[]; sets: Record<number, 1 | 2> } {
  const nodes = new Set<number>();
  const sets: Record<number, 1 | 2> = {};
  const main = () => [...nodes].filter((id) => !tree[id]?.[2]).length;
  const add = (id: number) => {
    if (nodes.has(id)) return true;
    if (!tree[id]?.[2] && main() >= limit) return false;
    nodes.add(id);
    return true;
  };
  for (const op of ops) {
    if (typeof op === "number") {
      if (!add(op)) break;
    } else if ("add" in op) {
      if (!op.add.every(add)) break;
    } else if ("remove" in op) {
      for (const id of op.remove) {
        nodes.delete(id);
        delete sets[id];
      }
    } else if (op.set === 1 || op.set === 2) {
      if (!add(op.id)) break;
      sets[op.id] = op.set;
    } else delete sets[op.id];
  }
  return { nodes: [...nodes], sets };
}

/** Passive points at a level: one a level after the first, plus about two quest points an act. */
const pointsAt = (level: number, actsDone: number) => Math.max(0, level - 1) + 2 * actsDone;

/** The planner as PoB XML. `gemNames` maps the game's gem ids to names; `tree` tells ascendancy nodes apart. */
export function plannerToXml(
  p: Planner,
  gemNames: Record<string, string>,
  tree: Tree,
  treeVersion: string,
  source: string,
  utility: ReadonlySet<string> = new Set(),
): string {
  type Stage = {
    title: string;
    nodes: number[];
    sets: Record<number, 1 | 2>;
    attributes?: Record<string, number>;
    groups: Planner["profiles"][number]["steps"][number]["groups"];
  };
  const stages: Stage[] = [];
  const asc = ascendancyOf(p.profiles.find((x) => x.ascendancy)?.ascendancy);
  for (const profile of p.profiles) {
    const campaign = /campaign|level/i.test(profile.name) && profile.steps.length > 1;
    if (campaign) {
      profile.steps.forEach((step, i) => {
        const next = profile.steps[i + 1];
        const limit = next ? pointsAt(levelFromTitle(next.name) ?? 99, i + 1) : Infinity;
        const { nodes, sets } = replayPassives(profile.passives, tree, limit);
        stages.push({ title: step.name || `${profile.name} ${i + 1}`, nodes, sets, attributes: profile.attributes, groups: step.groups });
      });
    } else {
      const last = profile.steps.at(-1);
      const { nodes, sets } = replayPassives(profile.passives, tree);
      stages.push({ title: profile.name, nodes, sets, attributes: profile.attributes, groups: last?.groups ?? [] });
    }
  }
  if (!stages.length) throw new PobError("That maxroll planner has no build in it.");
  // Titles must be unique: PoB pairs trees and skill sets by title.
  const seen = new Map<string, number>();
  for (const s of stages) {
    const n = (seen.get(s.title) ?? 0) + 1;
    seen.set(s.title, n);
    if (n > 1) s.title = `${s.title} (${n})`;
  }

  const gemXml = (g: { id: string; level: number; quality: number }) => {
    const name = gemNames[gemKey(g.id)];
    return name ? `<Gem nameSpec="${esc(name)}" gemId="${esc(g.id)}" level="${g.level}" quality="${g.quality}" enabled="true"/>` : "";
  };
  const groupXml = (groups: Planner["profiles"][number]["steps"][number]["groups"]) =>
    groups
      .map((g) => g.map(gemXml).join(""))
      .filter(Boolean)
      .map((gems) => `<Skill enabled="true">${gems}</Skill>`)
      .join("");
  const notes = [
    `${p.name}, from maxroll.gg: ${source}`,
    "",
    ...p.profiles.flatMap((profile) =>
      profile.steps.map(
        (s) =>
          `${profile.name}${s.name ? ` · ${s.name}` : ""}: ${s.groups
            .map((g) => g.map((x) => gemNames[gemKey(x.id)]).filter(Boolean).join(" + "))
            .filter(Boolean)
            .join(" | ")}`,
      ),
    ),
  ].join("\n");
  const level = p.profiles[0]?.level ?? 1;
  // The main skill comes from the last stage that lists gems (an endgame tree may list none).
  const lastWithGems = Math.max(0, stages.findLastIndex((s) => s.groups.some((g) => g.some((x) => gemNames[gemKey(x.id)]))));
  const main = mainGroup(p, stages[lastWithGems]?.groups ?? [], gemNames, utility);
  return `<PathOfBuilding2>
<Build className="${esc(asc.className ?? "")}" ascendClassName="${esc(asc.ascendancy ?? "None")}" level="${level}" mainSocketGroup="${main + 1}"/>
<Tree activeSpec="1" ordered="true">${stages.map((s) => specXml(s, treeVersion)).join("")}</Tree>
<Skills activeSkillSet="${lastWithGems + 1}">${stages.map((s, i) => `<SkillSet id="${i + 1}" title="${esc(s.title)}">${groupXml(s.groups)}</SkillSet>`).join("")}</Skills>
<Items/>
<Notes>${esc(notes)}</Notes>
</PathOfBuilding2>`;
}

function specXml(s: { title: string; nodes: number[]; sets: Record<number, 1 | 2>; attributes?: Record<string, number> }, treeVersion: string): string {
  const inSet = (n: 1 | 2) =>
    Object.entries(s.sets)
      .filter(([, v]) => v === n)
      .map(([k]) => k);
  const attr = (n: number) =>
    Object.entries(s.attributes ?? {})
      .filter(([k, v]) => v === n && s.nodes.includes(Number(k)))
      .map(([k]) => k)
      .join(",");
  const sets = ([1, 2] as const).map((n) => (inSet(n).length ? `<WeaponSet${n} nodes="${inSet(n).join(",")}"/>` : "")).join("");
  const over = s.attributes && Object.keys(s.attributes).length ? `<Overrides><AttributeOverride strNodes="${attr(0)}" dexNodes="${attr(1)}" intNodes="${attr(2)}"/></Overrides>` : "";
  return `<Spec title="${esc(s.title)}" treeVersion="${treeVersion}" nodes="${s.nodes.join(",")}">${sets}${over}</Spec>`;
}

/**
 * The main skill's group in the last stage: the one whose skill the planner is named after
 * ("Boneshatter Titan Leveling"), else the one with the most supports.
 */
function mainGroup(
  p: Planner,
  groups: Planner["profiles"][number]["steps"][number]["groups"],
  gemNames: Record<string, string>,
  utility: ReadonlySet<string>,
): number {
  // Only groups that make a <Skill> count, so indexes match the XML.
  const kept = groups.filter((g) => g.some((x) => gemNames[gemKey(x.id)]));
  const title = p.name.toLowerCase();
  const named = kept.findIndex((g) => {
    const skill = gemNames[gemKey(g[0]?.id ?? "")];
    return skill && title.includes(skill.toLowerCase());
  });
  if (named >= 0) return named;
  // Else the most-supported group whose skill isn't a buff, aura, herald or warcry.
  let best = -1;
  kept.forEach((g, i) => {
    if (utility.has(gemNames[gemKey(g[0]?.id ?? "")] ?? "")) return;
    if (best < 0 || g.length > kept[best].length) best = i;
  });
  return Math.max(best, 0);
}

/** PoB's code format: zlib-deflated XML in URL-safe base64. */
export async function encodePobCode(xml: string): Promise<string> {
  const stream = new Blob([new TextEncoder().encode(xml)]).stream().pipeThrough(new CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_");
}

async function getJson<T>(url: string, what: string): Promise<T> {
  const res = await fetch(url);
  if (res.status === 404) throw new PobError(`Maxroll has no ${what} at that link.`);
  if (!res.ok) throw new PobError("Maxroll didn't answer. Try again in a minute, or use the guide's Path of Building export instead.");
  return res.json() as Promise<T>;
}

/** A PoB code from a maxroll guide or planner link. */
export async function codeFromMaxroll(
  link: { planner: string } | { guide: string },
  load: { tree: () => Promise<{ version: string; nodes: Tree }>; gemNames: () => Promise<{ ids: Record<string, string>; utility?: string[] }> },
): Promise<{ code: string; source: string }> {
  let id: string;
  let source: string;
  if ("guide" in link) {
    const g = await getJson<{ title: string; planners: string[] }>(`/api/maxroll/guide/${link.guide}`, "guide");
    if (!g.planners.length) throw new PobError("That maxroll guide has no planner to import. Open its planner and paste that link.");
    id = g.planners[0];
    source = `https://maxroll.gg/poe2/build-guides/${link.guide}`;
  } else {
    id = link.planner;
    source = `https://maxroll.gg/poe2/planner/${id}`;
  }
  const [planner, tree, gems] = await Promise.all([getJson<Planner>(`/api/maxroll/planner/${id}`, "planner"), load.tree(), load.gemNames()]);
  return { code: await encodePobCode(plannerToXml(planner, gems.ids, tree.nodes, tree.version, source, new Set(gems.utility ?? []))), source };
}
