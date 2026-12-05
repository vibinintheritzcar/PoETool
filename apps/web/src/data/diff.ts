// What the target build has that your character doesn't: gems, passives and gear.
// Read straight from both builds; nothing here is ranked by impact (that needs the upgrade engine).
import type { BuildDiff, BuildView, GearItem } from "./types.ts";

export interface SkillChange {
  skill: string;
  /** "missing": you don't use this skill. "supports": you do, with different supports. */
  kind: "missing" | "supports";
  add: string[];
  remove: string[];
  main: boolean;
}

export interface GearChange {
  slot: string;
  yours?: GearItem;
  theirs: GearItem;
  /** "empty": nothing in your slot. "unique": the target uses a specific unique. "mods": the target's item has mods yours lacks. */
  kind: "empty" | "unique" | "mods";
  /** The target's mod lines with no counterpart on your item. */
  lacking: string[];
  extra: string[];
  rolls: { yours: string; theirs: string }[];
}

export interface PassiveChange {
  /** Passives the target has allocated and you don't. */
  missing: number[];
  /** Passives you have that the target doesn't. */
  extra: number[];
}

export interface RealDiff {
  skills: SkillChange[];
  gear: GearChange[];
  gearCompared: boolean;
  passives: PassiveChange | null;
  treeVersionMismatch: boolean;
}

const norm = (s: string) => s.trim().toLowerCase();

const modText = (line: string) => norm(line).replace(/\s+/g, " ");
// Keep the modifier's sign, units and range structure when matching possible roll changes.
const modTemplate = (line: string) => modText(line).replace(/\d+(?:\.\d+)?/g, "#");

function compareMods(yours: string[], theirs: string[]) {
  const extra = [...yours];
  const lacking = theirs.filter((mod) => {
    const same = extra.findIndex((line) => modText(line) === modText(mod));
    if (same < 0) return true;
    extra.splice(same, 1);
    return false;
  });
  const rolls: GearChange["rolls"] = [];
  const unmatched = lacking.filter((mod) => {
    const template = modTemplate(mod);
    if (lacking.filter((line) => modTemplate(line) === template).length !== 1) return true;
    const matches = extra.filter((line) => modTemplate(line) === template);
    if (matches.length !== 1) return true;
    rolls.push({ yours: matches[0]!, theirs: mod });
    extra.splice(extra.indexOf(matches[0]!), 1);
    return false;
  });
  return { lacking: unmatched, extra, rolls };
}

function skillChanges(you: BuildView, target: BuildView): SkillChange[] {
  const mine = new Map((you.skills ?? []).map((g) => [norm(g.skill), g]));
  const out: SkillChange[] = [];
  for (const g of target.skills ?? []) {
    if (g.note === "Turned off") continue;
    const yours = mine.get(norm(g.skill));
    if (!yours) {
      out.push({ skill: g.skill, kind: "missing", add: g.supports, remove: [], main: !!g.main });
      continue;
    }
    const have = new Set(yours.supports.map(norm));
    const want = new Set(g.supports.map(norm));
    const add = g.supports.filter((s) => !have.has(norm(s)));
    const remove = yours.supports.filter((s) => !want.has(norm(s)));
    if (add.length || remove.length) out.push({ skill: g.skill, kind: "supports", add, remove, main: !!g.main });
  }
  // The main skill first: it carries the build.
  return out.sort((a, b) => Number(b.main) - Number(a.main));
}

function gearChanges(you: BuildView, target: BuildView): GearChange[] {
  const mine = new Map((you.gear ?? []).map((g) => [g.slot, g]));
  const out: GearChange[] = [];
  for (const theirs of target.gear ?? []) {
    const yours = mine.get(theirs.slot);
    if (!yours) {
      out.push({ slot: theirs.slot, theirs, kind: "empty", lacking: theirs.mods, extra: [], rolls: [] });
      continue;
    }
    const kind = theirs.rarity === "unique" && (yours.rarity !== "unique" || norm(yours.name) !== norm(theirs.name)) ? "unique" : "mods";
    let mods = compareMods(yours.mods, theirs.mods);
    // A unique is one decision, not a list of mods: swapping to the target's unique shows as one
    // change, and when yours is a unique and theirs isn't, your unique's mods aren't "missing".
    if (kind === "unique") mods = { lacking: [], extra: [], rolls: [] };
    else if (yours.rarity === "unique" && norm(yours.name) !== norm(theirs.name)) mods = { lacking: mods.lacking, extra: [], rolls: [] };
    if (
      kind === "unique" ||
      norm(yours.base) !== norm(theirs.base) ||
      yours.rarity !== theirs.rarity ||
      mods.lacking.length ||
      mods.extra.length ||
      mods.rolls.length
    ) {
      out.push({ slot: theirs.slot, yours, theirs, kind, ...mods });
    }
  }
  return out;
}

function passiveChanges(you: BuildView, target: BuildView): PassiveChange | null {
  if (!you.allocated?.length || !target.allocated?.length) return null;
  const mine = new Set(you.allocated);
  const theirs = new Set(target.allocated);
  return {
    missing: target.allocated.filter((id) => !mine.has(id)),
    extra: you.allocated.filter((id) => !theirs.has(id)),
  };
}

/** Null when the builds can't be compared part by part (one of them has no gear, gems or passives to read). */
export function diffBuilds(you: BuildView, target: BuildView): RealDiff | null {
  const comparable = (b: BuildView) => !!(b.gear?.length || b.skills?.length || b.allocated?.length);
  if (!comparable(you) || !comparable(target)) return null;
  const treeVersionMismatch = !!you.treeVersion && !!target.treeVersion && you.treeVersion !== target.treeVersion;
  const gearCompared = !!you.gear && !!target.gear;
  return {
    skills: skillChanges(you, target),
    gear: gearCompared ? gearChanges(you, target) : [],
    gearCompared,
    passives: treeVersionMismatch ? null : passiveChanges(you, target),
    treeVersionMismatch,
  };
}

export function diffIsEmpty(d: RealDiff): boolean {
  return !d.skills.length && d.gearCompared && !d.gear.length && !!d.passives && !d.passives.missing.length && !d.passives.extra.length;
}

/** The target page's short "What's different" summary, from real differences. */
export function summarizeDiff(d: RealDiff): BuildDiff {
  const missing = d.passives?.missing.length ?? 0;
  const extra = d.passives?.extra.length ?? 0;
  return {
    gear: {
      summary: !d.gearCompared
        ? "Gear comparison is unavailable for this pair."
        : d.gear.length
          ? `${d.gear.length} ${d.gear.length === 1 ? "gear slot differs" : "gear slots differ"} from the target.`
          : "No differences found in the target's equipped slots.",
      items: d.gear.map((g) => g.slot),
    },
    gems: {
      summary: d.skills.length
        ? `${d.skills.length} ${d.skills.length === 1 ? "skill needs" : "skills need"} changes.`
        : "Your skills and supports match.",
      items: d.skills.map((c) => (c.kind === "missing" ? `Add ${c.skill}` : `New supports on ${c.skill}`)),
    },
    passives: {
      summary: d.treeVersionMismatch
        ? "These builds use different passive tree versions."
        : !d.passives
          ? "Passive comparison is unavailable for this pair."
          : missing
            ? `The target has ${missing} passives you don't.`
            : "You have every passive the target has.",
      items: extra ? [`You have ${extra} the target doesn't`] : [],
    },
  };
}
