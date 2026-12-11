// Path of Building codes and pobb.in links: decode them and read what a build (a guide's, or the
// player's own) contains. Read only: no PoB maths, just what the build says to take.
//
// A PoB code is the build's XML, zlib-compressed, then base64 with - and _ for + and /.
// A guide often has several passive trees, skill sets and item sets, one per stage ("Level 30",
// "Act 3", "Endgame"). PoB pairs them into loadouts by matching titles, or by {1,2} tags in them;
// we do the same and fall back to their order.
import { parsePobItem } from "./pobItem.ts";
import type { ParsedItem } from "../items/parse.ts";
import { child, childrenOf, parseXml, type XmlNode } from "./xml.ts";

export interface BuildGem {
  name: string;
  level: number;
  quality: number;
  support: boolean;
  enabled: boolean;
}

export interface SkillGroup {
  label?: string;
  slot?: string;
  enabled: boolean;
  gems: BuildGem[];
}

export interface GearSlot {
  slot: string;
  item: ParsedItem;
}

export interface BuildStage {
  title: string;
  /** The character level this stage is for, when the title says (Level 30, Act 3, Endgame…). */
  level?: number;
  /**
   * The version this stage belongs to, when the guide offers alternatives side by side (a maxroll
   * planner's "Thrillsteel Endgame" and "Constricting Command Endgame"). Stages without one are in every version.
   */
  version?: string;
  nodes: number[];
  /** Passives taken for one weapon set only: node id -> 1 or 2. */
  weaponSets?: Record<number, 1 | 2>;
  /** What Attribute nodes give: node id -> 1 Strength, 2 Dexterity, 3 Intelligence. */
  attributes?: Record<number, 1 | 2 | 3>;
  /** Jewels in sockets: socket node id -> PoB's item text. */
  jewels?: Record<number, string>;
  skills: SkillGroup[];
  gear: GearSlot[];
}

export interface Build {
  className?: string;
  ascendancy?: string;
  level?: number;
  /** The tree version PoB used, e.g. "0_5". */
  treeVersion?: string;
  stages: BuildStage[];
  /** Index into stages of the one the build was saved on. */
  activeStage: number;
  /** The version shown until the player picks one (see BuildStage.version). */
  defaultVersion?: string;
  /** Each stage lists its passives in the order the guide takes them (maxroll planners; PoB doesn't keep an order). */
  ordered?: boolean;
  /** The skill PoB shows as the build's main skill, if set. */
  mainSkill?: string;
  notes: string;
}

export class PobError extends Error {}

const POBB = /^(?:https?:\/\/)?pobb\.in\/(?:u\/[\w-]+\/)?([\w-]{6,40})\/?(?:raw)?\/?$/i;

/** The pobb.in id in a link, if the text is one. */
export function pobbId(text: string): string | undefined {
  return POBB.exec(text.trim())?.[1];
}

/** Turns a PoB code into its XML. */
export async function decodePobCode(code: string): Promise<string> {
  const clean = code.trim().replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/=]{20,}$/.test(clean)) throw new PobError("That doesn't look like a Path of Building code.");
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    const bin = atob(clean.padEnd(Math.ceil(clean.length / 4) * 4, "="));
    bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    throw new PobError("That doesn't look like a Path of Building code.");
  }
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
    return await new Response(stream).text();
  } catch {
    throw new PobError("That code is cut short or damaged. Copy it again from Path of Building or pobb.in.");
  }
}

const ACT_LEVEL: Record<string, number> = { "1": 1, "2": 16, "3": 29, "4": 42, "5": 50, "6": 55 };

/** The level a stage title points at: "Level 30" → 30, "Act 3" → 29, "Late Campaign" → 45, "Late Endgame" → 92. */
export function levelFromTitle(title: string): number | undefined {
  const t = title.toLowerCase();
  const valid = (m: RegExpExecArray | null) => (m && Number(m[1]) >= 1 && Number(m[1]) <= 100 ? Number(m[1]) : undefined);
  const named = valid(/\b(?:level|lvl|lv|l|niveau|nivel)\.?\s*(\d{1,3})\b/.exec(t));
  if (named) return named;
  const act = /\b(?:act\s*|a)([1-6])\b/.exec(t);
  if (act) return ACT_LEVEL[act[1]];
  const bare = valid(/^(\d{1,3})\b/.exec(t)) ?? valid(/\b(\d{1,3})\s*(?:\+|-\s*\d{1,3})?\s*$/.exec(t));
  if (bare) return bare;
  if (/interlude/.test(t)) return 55;
  // Distinguish campaign progression before generic "late" / endgame checks.
  if (/campaign|leveling/.test(t)) {
    if (/late/.test(t)) return 45;
    if (/mid|progress/.test(t)) return 30;
    return 1;
  }
  if (/late\s*(?:end\s*game|game)|pinnacle|uber/.test(t)) return 92;
  if (/early\s*end\s*game/.test(t)) return 85;
  if (/late\s*(?:atlas|maps?)|red\s*maps?|t1[1-6]\b/.test(t)) return 82;
  if (/(?:atlas|map)\s*progress|mid\s*(?:atlas|maps?)|yellow\s*maps?/.test(t)) return 75;
  if (/early\s*(?:atlas|maps?)|white\s*maps?/.test(t)) return 68;
  if (/end\s*game|maps?\b|mapping|atlas|t10\b|\blate\b/.test(t)) return 70;
  if (/early|start/.test(t)) return 1;
  return undefined;
}

const tagIds = (title: string) => /\{([\w,]+)\}/.exec(title)?.[1].split(",") ?? [];
const plainTitle = (title: string) => title.replace(/\{[\w,]+\}/, "").trim();

/** Picks the set that goes with a tree: same {id} tag, else same title, else same position. */
function pair<T extends { title: string }>(sets: T[], title: string, index: number): T | undefined {
  if (sets.length <= 1) return sets[0];
  const ids = tagIds(title);
  const byTag = ids.length ? sets.find((s) => tagIds(s.title).some((id) => ids.includes(id))) : undefined;
  const byTitle = sets.find((s) => plainTitle(s.title).toLowerCase() === plainTitle(title).toLowerCase());
  return byTag ?? byTitle ?? sets[index] ?? sets[sets.length - 1];
}

const SLOT_ORDER = ["Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt", "Flask 1", "Flask 2", "Charm 1", "Charm 2", "Charm 3"];

export function parseBuild(xml: string): Build {
  const root = child(parseXml(xml), "PathOfBuilding2") ?? child(parseXml(xml), "PathOfBuilding");
  if (!root) throw new PobError("That isn't a Path of Building build.");
  const b = child(root, "Build");

  const idList = (v: string | undefined) =>
    (v ?? "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0);
  const itemText = new Map(childrenOf(child(root, "Items"), "Item").map((it) => [it.attrs.id, it.text]));
  const specs = childrenOf(child(root, "Tree"), "Spec").map((s, i) => {
    const weaponSets: Record<number, 1 | 2> = {};
    for (const set of [1, 2] as const) for (const id of idList(child(s, `WeaponSet${set}`)?.attrs.nodes)) weaponSets[id] = set;
    const attributes: Record<number, 1 | 2 | 3> = {};
    const over = child(child(s, "Overrides"), "AttributeOverride");
    (["strNodes", "dexNodes", "intNodes"] as const).forEach((k, a) => {
      for (const id of idList(over?.attrs[k])) attributes[id] = (a + 1) as 1 | 2 | 3;
    });
    const jewels: Record<number, string> = {};
    for (const sock of childrenOf(child(s, "Sockets"), "Socket")) {
      const text = itemText.get(sock.attrs.itemId);
      if (Number(sock.attrs.nodeId) > 0 && text) jewels[Number(sock.attrs.nodeId)] = text;
    }
    const some = <T extends object>(o: T) => (Object.keys(o).length ? o : undefined);
    return {
      title: s.attrs.title || (i === 0 ? "Default" : `Tree ${i + 1}`),
      version: s.attrs.treeVersion,
      // Written by our maxroll import only (src/build/maxroll.ts); PoB ignores them.
      ecLevel: Number(s.attrs.ecLevel) || undefined,
      ecVersion: s.attrs.ecVersion || undefined,
      nodes: idList(s.attrs.nodes),
      weaponSets: some(weaponSets),
      attributes: some(attributes),
      jewels: some(jewels),
    };
  });
  const skillSetsXml = childrenOf(child(root, "Skills"), "SkillSet");
  // Old exports put <Skill> straight under <Skills>.
  const skillSets = (skillSetsXml.length ? skillSetsXml : [child(root, "Skills")].filter((n): n is XmlNode => !!n)).map((set, i) => ({
    title: set.attrs.title || (i === 0 ? "Default" : `Skills ${i + 1}`),
    groups: childrenOf(set, "Skill")
      .map((s) => ({
        label: s.attrs.label || undefined,
        slot: s.attrs.slot || undefined,
        enabled: s.attrs.enabled !== "false",
        gems: childrenOf(s, "Gem")
          .map((g) => ({
            name: g.attrs.nameSpec ?? "",
            level: Number(g.attrs.level) || 1,
            quality: Number(g.attrs.quality) || 0,
            support: /Support/i.test(g.attrs.gemId ?? g.attrs.skillId ?? ""),
            enabled: g.attrs.enabled !== "false",
          }))
          .filter((g) => g.name),
      })),
    // Empty groups stay, so mainSocketGroup still points at the right one.
  }));
  const itemsXml = child(root, "Items");
  const items = itemText;
  const itemSets = childrenOf(itemsXml, "ItemSet").map((set, i) => ({
    title: set.attrs.title || (i === 0 ? "Default" : `Gear ${i + 1}`),
    gear: childrenOf(set, "Slot")
      .filter((s) => s.attrs.itemId && s.attrs.itemId !== "0" && items.has(s.attrs.itemId) && !/Swap|Abyssal|Socket/i.test(s.attrs.name ?? ""))
      .map((s) => ({ slot: s.attrs.name, item: parsePobItem(items.get(s.attrs.itemId) ?? "") }))
      .sort((a, b) => (SLOT_ORDER.indexOf(a.slot) + 99) % 99 - (SLOT_ORDER.indexOf(b.slot) + 99) % 99),
  }));

  const trees = specs.length ? specs : [{ title: "Default", version: undefined, nodes: [] }];
  const stages: BuildStage[] = trees.map((spec, i) => {
    const title = plainTitle(spec.title) || spec.title;
    return {
      title,
      level: ("ecLevel" in spec ? spec.ecLevel : undefined) ?? levelFromTitle(title),
      ...("ecVersion" in spec && spec.ecVersion ? { version: spec.ecVersion } : {}),
      nodes: spec.nodes,
      ...("weaponSets" in spec ? { weaponSets: spec.weaponSets, attributes: spec.attributes, jewels: spec.jewels } : {}),
      skills: pair(skillSets, spec.title, i)?.groups ?? [],
      gear: pair(itemSets, spec.title, i)?.gear ?? [],
    };
  });
  const activeSpec = Number(child(root, "Tree")?.attrs.activeSpec) || 1;
  const activeSkills = skillSets[(Number(child(root, "Skills")?.attrs.activeSkillSet) || 1) - 1] ?? skillSets[0];
  const mainGroup = activeSkills?.groups[(Number(b?.attrs.mainSocketGroup) || 1) - 1];
  return {
    className: b?.attrs.className || undefined,
    ascendancy: b?.attrs.ascendClassName && b.attrs.ascendClassName !== "None" ? b.attrs.ascendClassName : undefined,
    level: Number(b?.attrs.level) || undefined,
    treeVersion: specs[activeSpec - 1]?.version ?? specs[0]?.version,
    stages,
    activeStage: Math.min(Math.max(activeSpec - 1, 0), stages.length - 1),
    defaultVersion: child(root, "Tree")?.attrs.ecVersion || undefined,
    ...(child(root, "Tree")?.attrs.ordered === "true" ? { ordered: true } : {}),
    mainSkill: mainGroup?.gems.find((g) => !g.support)?.name,
    notes: (child(root, "Notes")?.text ?? "").replace(/\^x[0-9A-Fa-f]{6}|\^\d/g, "").trim(),
  };
}

/** The guide's versions, in order: empty for a guide without alternatives (every PoB code, most maxroll guides). */
export function guideVersions(build: Build): string[] {
  return [...new Set(build.stages.flatMap((s) => (s.version ? [s.version] : [])))];
}

/** The version to show: the player's pick if the guide has it, else the guide's default, else its first. */
export function pickVersion(build: Build, picked?: string): string | undefined {
  const all = guideVersions(build);
  if (!all.length) return undefined;
  return [picked, build.defaultVersion].find((v) => v && all.includes(v)) ?? all[0];
}

/** Indexes into build.stages of the stages in a version (all of them for a guide without versions). */
export function stagesIn(build: Build, version: string | undefined): number[] {
  return build.stages.flatMap((s, i) => (!s.version || !version || s.version === version ? [i] : []));
}

/** The stage for a character level: the last one (in the version) whose level is at or below it. */
export function stageForLevel(build: Build, level: number | undefined, version?: string): number {
  const shown = stagesIn(build, pickVersion(build, version));
  const fallback = shown.includes(build.activeStage) ? build.activeStage : (shown[0] ?? 0);
  if (!level) return fallback;
  let best = -1;
  for (const i of shown) {
    const s = build.stages[i];
    if (s.level !== undefined && s.level <= level && (best < 0 || (build.stages[best].level ?? 0) <= s.level)) best = i;
  }
  return best >= 0 ? best : shown.some((i) => build.stages[i].level !== undefined) ? shown[0] : fallback;
}

/** The build with only one version's stages (the whole build for a guide without versions), for the Tree tab's route. */
export function versionView(build: Build, picked?: string): Build {
  const shown = stagesIn(build, pickVersion(build, picked));
  if (shown.length === build.stages.length) return build;
  const active = shown.indexOf(build.activeStage);
  return { ...build, stages: shown.map((i) => build.stages[i]), activeStage: active >= 0 ? active : 0 };
}

/** The stage the Build tab shows: the one the player picked (if it's in their version), else the one for their level. */
export function currentStage(build: Build, picked: { stage?: number; version?: string }, level: number | undefined): number {
  const shown = stagesIn(build, pickVersion(build, picked.version));
  if (picked.stage !== undefined && shown.includes(picked.stage)) return picked.stage;
  return Math.min(stageForLevel(build, level, picked.version), build.stages.length - 1);
}

/** The main skill: the enabled group with the most supports, first gem not a support. */
export function mainSkill(stage: BuildStage): string | undefined {
  const groups = stage.skills.filter((g) => g.enabled && g.gems.some((x) => !x.support));
  groups.sort((a, b) => b.gems.length - a.gems.length);
  return groups[0]?.gems.find((g) => !g.support)?.name;
}
