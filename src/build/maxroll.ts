// Maxroll build guides (D12). A maxroll guide link or planner link becomes a Path of Building code,
// so the Build tab, the Tree import and the chat read it like any PoB code. The Worker fetches and
// trims the planner (worker/maxroll.ts); this file writes it as PoB's XML and encodes it.
//
// A planner has profiles (Campaign, Mapping, Endgame…), each with its passives in the order the
// guide takes them and its gems step by step (Act 1, Act 2…). A campaign profile with steps becomes
// one stage per step, its passives cut where the points run out at that act; other profiles become
// one stage each. Maxroll calls every profile a "build variant", but most are steps of one build
// (Level 1-22, then the Shield Wall swap, then Endgame). Real alternatives become versions (the
// Build tab's Version switch): a profile's passive trees for the same level ("Thrillsteel Endgame" |
// "Constricting Command Endgame"), or neighbouring profiles that are the same step of different
// builds (Witch Hunter / Gemling Legionnaire). Stage levels are fixed up so they climb: "Level 1-22"
// ends at 22, so the next stage starts there. Both ride in the XML as ec* attributes PoB ignores.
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
    /** The profile's passive trees when it has more than one; passives and attributes are the active one's. */
    variants?: { name: string; passives: PassiveOp[]; attributes?: Record<string, number> }[];
    active?: number;
    steps: { name: string; groups: { id: string; level: number; quality: number }[][] }[];
  }[];
}

type Profile = Planner["profiles"][number];
type Groups = Profile["steps"][number]["groups"];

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

/** Words that say when in a build a tree is for, not which build it is. */
const PROGRESS_WORDS = new Set(
  "early mid late campaign act acts level lvl leveling levelling maps map mapping endgame end game min max aspirational set tree variant start red white yellow high low budget interlude interludes full general the and of with build guide version".split(" "),
);
/** A respec or a swap is the next step of the same build, never an alternative. */
const PROGRESSION = /\b(?:respec|swap|continued?|progression|step)\b/i;
const GENERIC_STEP = /^(?:set|tree|variant|step)?\s*\d*$/i;
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const firstWord = (s: string) => {
  const w = words(s)[0];
  return w && !PROGRESS_WORDS.has(w) && !/^\d/.test(w) ? w : undefined;
};

/** The level a range in a title ends at: "Level 1-22" -> 22, "22-35" -> 35. Not act ranges ("Act 5-7"). */
export function rangeEnd(title: string): number | undefined {
  if (/\bacts?\s*\d/i.test(title)) return undefined;
  const m = /(\d{1,3})\s*(?:-|–|to)\s*(\d{1,3})\b/i.exec(title);
  if (!m) return undefined;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return b > a && b <= 100 ? b : undefined;
}

/**
 * A profile's passive trees are alternatives (Thrillsteel / Constricting Command Endgame) when each is
 * for the same level and none is a respec or swap. Otherwise they're steps (Campaign | Campaign respec,
 * Maps | Red Maps) and only the active one is read, as before.
 */
export function variantsAreAlternatives(profile: Profile): boolean {
  const v = profile.variants ?? [];
  if (v.length < 2 || v.some((x) => PROGRESSION.test(x.name))) return false;
  // A profile named only "Variant 1" says nothing about its level.
  const own = GENERIC_STEP.test(profile.name.trim()) ? undefined : levelFromTitle(profile.name);
  const levels = v.map((x) => levelFromTitle(x.name) ?? own);
  return levels.every((l) => l !== undefined && l === levels[0]);
}

/**
 * Two neighbouring profiles are alternatives when they have the same gem steps (Witch Hunter and
 * Gemling Legionnaire, both "General Mapping"), or start with the same build word and are for the same
 * level (Hybrid Voltaxic / Hybrid Phys). "Tactician Campaign" / "Tactician Endgame" are steps.
 */
export function profilesAreAlternatives(a: Profile, b: Profile): boolean {
  if (PROGRESSION.test(a.name) || PROGRESSION.test(b.name)) return false;
  const steps = (p: Profile) => p.steps.map((s) => s.name.trim().toLowerCase()).join(" / ");
  if (steps(a) && steps(a) === steps(b) && !a.steps.every((s) => GENERIC_STEP.test(s.name.trim()))) return true;
  if (levelFromTitle(a.name) !== levelFromTitle(b.name)) return false;
  const same = (x: string | undefined, y: string | undefined) => !!x && x === y;
  return same(firstWord(a.name), firstWord(b.name)) || same(firstWord(a.steps.at(-1)?.name ?? ""), firstWord(b.steps.at(-1)?.name ?? ""));
}

/** Maps start about here: stage levels are only fixed up below it. */
const MAPS_LEVEL = 65;

/** Passive points at a level: one a level after the first, plus about two quest points an act. */
const pointsAt = (level: number, actsDone: number) => Math.max(0, level - 1) + 2 * actsDone;

type Draft = {
  title: string;
  ops: PassiveOp[];
  attributes?: Record<string, number>;
  groups: Groups;
  /** For a campaign step: its index, so its passives can be cut at the next step's level. */
  step?: number;
  level?: number;
};

/** A profile's stages: one per step for a campaign profile, else one (named `title` if given). */
function expand(profile: Profile, ops: PassiveOp[], attributes: Record<string, number> | undefined, title?: string): Draft[] {
  if (/campaign|level/i.test(profile.name) && profile.steps.length > 1)
    return profile.steps.map((step, i) => ({ title: step.name || `${profile.name} ${i + 1}`, ops, attributes, groups: step.groups, step: i }));
  const step = title && profile.steps.find((s) => s.name.trim().toLowerCase() === title.toLowerCase());
  return [{ title: title ?? profile.name, ops, attributes, groups: (step || profile.steps.at(-1))?.groups ?? [] }];
}

/** The planner as PoB XML. `gemNames` maps the game's gem ids to names; `tree` tells ascendancy nodes apart. */
export function plannerToXml(
  p: Planner,
  gemNames: Record<string, string>,
  tree: Tree,
  treeVersion: string,
  source: string,
  utility: ReadonlySet<string> = new Set(),
  /** The guide page's title, to pick the version it's named after. */
  guideTitle?: string,
): string {
  // Units in build order: most have one option; the first set of alternatives has one per version.
  type Option = { version?: string; drafts: Draft[] };
  const units: { options: Option[]; first?: number }[] = [];
  let versioned = false;
  for (let i = 0; i < p.profiles.length; i++) {
    const profile = p.profiles[i];
    let j = i;
    while (!versioned && j + 1 < p.profiles.length && profilesAreAlternatives(p.profiles[j], p.profiles[j + 1])) j++;
    if (j > i) {
      versioned = true;
      units.push({ options: p.profiles.slice(i, j + 1).map((x) => ({ version: x.name, drafts: expand(x, x.passives, x.attributes) })) });
      i = j;
    } else if (!versioned && variantsAreAlternatives(profile)) {
      versioned = true;
      const variants = profile.variants ?? [];
      units.push({ options: variants.map((v) => ({ version: v.name, drafts: expand(profile, v.passives, v.attributes, v.name) })) });
    } else units.push({ options: [{ drafts: expand(profile, profile.passives, profile.attributes) }] });
  }
  const alternatives = units.find((u) => u.options.length > 1);
  if (alternatives) {
    // Unique version names, and the default: the one the guide is named after, else the first.
    const seen = new Map<string, number>();
    for (const o of alternatives.options) {
      const n = (seen.get(o.version!) ?? 0) + 1;
      seen.set(o.version!, n);
      if (n > 1) o.version = `${o.version} (${n})`;
    }
    const titleWords = new Set(words(guideTitle ?? p.name));
    const named = alternatives.options.findIndex((o) => {
      const w = words(o.version!).filter((x) => x.length > 2 && !PROGRESS_WORDS.has(x));
      return w.length > 0 && w.every((x) => titleWords.has(x));
    });
    alternatives.first = Math.max(named, 0);
  }
  const defaultVersion = alternatives?.options[alternatives.first ?? 0].version;

  // Levels climb through the campaign: a stage with none, or one lower than the stage before
  // ("Shield Wall Campaign" -> 1 after "Level 1-22"), starts where the one before ends. Not past the
  // campaign: a planner that starts over after an endgame tree keeps its own levels. Each version
  // starts from the same place, and versions of one stage share its level.
  let prev: { level?: number; end?: number } = {};
  for (const unit of units) {
    let after = prev;
    unit.options.forEach((o, k) => {
      let at = prev;
      for (const d of o.drafts) {
        const raw = levelFromTitle(d.title);
        const floor = at.end ?? at.level;
        const behind = raw !== undefined && floor !== undefined && raw < floor && floor < MAPS_LEVEL;
        d.level = raw === undefined ? at.end : behind ? Math.max(floor, (at.level ?? 0) + 1) : raw;
        at = { level: d.level ?? at.level, end: rangeEnd(d.title) };
      }
      if (k === 0) after = at;
    });
    if (unit.options.length > 1 && unit.options.every((o) => o.drafts.length === 1)) {
      const level = unit.options.map((o) => o.drafts[0].level).find((l) => l !== undefined);
      for (const o of unit.options) o.drafts[0].level = level;
    }
    prev = after;
  }

  type Stage = {
    title: string;
    level?: number;
    version?: string;
    nodes: number[];
    sets: Record<number, 1 | 2>;
    attributes?: Record<string, number>;
    groups: Groups;
  };
  const stages: Stage[] = [];
  for (const unit of units)
    for (const o of unit.options)
      o.drafts.forEach((d, i) => {
        // A campaign step's passives stop where the points run out at the next step's level.
        const next = d.step !== undefined ? o.drafts[i + 1] : undefined;
        const limit = next?.step !== undefined ? pointsAt(next.level ?? 99, d.step! + 1) : Infinity;
        const { nodes, sets } = replayPassives(d.ops, tree, limit);
        stages.push({ title: d.title, level: d.level, version: o.version, nodes, sets, attributes: d.attributes, groups: d.groups });
      });
  if (!stages.length) throw new PobError("That maxroll planner has no build in it.");
  // Titles must be unique: PoB pairs trees and skill sets by title. Versions' stages get a {n} tag
  // instead, which PoB also pairs by and our reader drops, so both versions can have an "Act 1".
  const seen = new Map<string, number>();
  stages.forEach((s, i) => {
    if (s.version) {
      s.title = `${s.title} {${i + 1}}`;
      return;
    }
    const n = (seen.get(s.title) ?? 0) + 1;
    seen.set(s.title, n);
    if (n > 1) s.title = `${s.title} (${n})`;
  });

  const gemXml = (g: { id: string; level: number; quality: number }) => {
    const name = gemNames[gemKey(g.id)];
    return name ? `<Gem nameSpec="${esc(name)}" gemId="${esc(g.id)}" level="${g.level}" quality="${g.quality}" enabled="true"/>` : "";
  };
  const groupXml = (groups: Groups) =>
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
  // The main skill comes from the last stage (of the default version) that lists gems (an endgame tree may list none).
  const lastWithGems = Math.max(
    0,
    stages.findLastIndex((s) => (!s.version || s.version === defaultVersion) && s.groups.some((g) => g.some((x) => gemNames[gemKey(x.id)]))),
  );
  const main = mainGroup(p, stages[lastWithGems]?.groups ?? [], gemNames, utility);
  const asc = ascendancyOf(p.profiles.find((x) => x.ascendancy)?.ascendancy);
  return `<PathOfBuilding2>
<Build className="${esc(asc.className ?? "")}" ascendClassName="${esc(asc.ascendancy ?? "None")}" level="${level}" mainSocketGroup="${main + 1}"/>
<Tree activeSpec="1" ordered="true"${defaultVersion ? ` ecVersion="${esc(defaultVersion)}"` : ""}>${stages.map((s) => specXml(s, treeVersion)).join("")}</Tree>
<Skills activeSkillSet="${lastWithGems + 1}">${stages.map((s, i) => `<SkillSet id="${i + 1}" title="${esc(s.title)}">${groupXml(s.groups)}</SkillSet>`).join("")}</Skills>
<Items/>
<Notes>${esc(notes)}</Notes>
</PathOfBuilding2>`;
}

function specXml(
  s: { title: string; level?: number; version?: string; nodes: number[]; sets: Record<number, 1 | 2>; attributes?: Record<string, number> },
  treeVersion: string,
): string {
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
  const ec = `${s.level !== undefined ? ` ecLevel="${s.level}"` : ""}${s.version ? ` ecVersion="${esc(s.version)}"` : ""}`;
  return `<Spec title="${esc(s.title)}" treeVersion="${treeVersion}" nodes="${s.nodes.join(",")}"${ec}>${sets}${over}</Spec>`;
}

/**
 * The main skill's group in the last stage: the one whose skill the planner is named after
 * ("Boneshatter Titan Leveling"), else the one with the most supports.
 */
function mainGroup(
  p: Planner,
  groups: Groups,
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
  let title: string | undefined;
  if ("guide" in link) {
    const g = await getJson<{ title: string; planners: string[] }>(`/api/maxroll/guide/${link.guide}`, "guide");
    if (!g.planners.length) throw new PobError("That maxroll guide has no planner to import. Open its planner and paste that link.");
    id = g.planners[0];
    title = g.title;
    source = `https://maxroll.gg/poe2/build-guides/${link.guide}`;
  } else {
    id = link.planner;
    source = `https://maxroll.gg/poe2/planner/${id}`;
  }
  const [planner, tree, gems] = await Promise.all([getJson<Planner>(`/api/maxroll/planner/${id}`, "planner"), load.tree(), load.gemNames()]);
  return { code: await encodePobCode(plannerToXml(planner, gems.ids, tree.nodes, tree.version, source, new Set(gems.utility ?? []), title)), source };
}
