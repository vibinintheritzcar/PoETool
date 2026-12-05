// Turns the engine's build summary into the view model, and derives problems from it.
import type { LoadResult, NewerContent } from "../engine/protocol.ts";
import { resistanceGap } from "./stats.ts";
import type { BuildView, GearItem, Problem, Rarity, ResistanceGaps, SkillGroup, Stats } from "./types.ts";

// PoB's slot names, in the words the game's character screen uses.
export const SLOT_NAMES: Record<string, string> = {
  "Weapon 1": "Weapon",
  "Weapon 2": "Off hand",
  "Body Armour": "Body armour",
  "Ring 1": "Left ring",
  "Ring 2": "Right ring",
  "Ring 3": "Third ring",
};

function rarityOf(r: string): Rarity {
  const v = r.toLowerCase();
  if (v === "unique" || v === "relic") return "unique";
  if (v === "rare" || v === "magic") return v;
  return "normal";
}

function gearFrom(details: NonNullable<LoadResult["details"]>): GearItem[] {
  return details.gear.map((g) => ({
    slot: SLOT_NAMES[g.slot] ?? g.slot,
    name: g.name,
    base: g.base,
    rarity: rarityOf(g.rarity),
    mods: g.mods,
    raw: g.raw,
  }));
}

function skillsFrom(details: NonNullable<LoadResult["details"]>): SkillGroup[] {
  return details.skills.map((s) => ({
    group: s.group,
    skill: s.skill,
    supports: s.supports,
    main: s.main || undefined,
    note: s.enabled ? undefined : "Turned off",
  }));
}

/** PoB's own slot name for a slot as the UI names it. */
export const pobSlot = (slot: string) => Object.entries(SLOT_NAMES).find(([, v]) => v === slot)?.[0] ?? slot;

const finite = (v: number | undefined) => (v !== undefined && Number.isFinite(v) ? v : undefined);

/** PoB's headline outputs as the UI's stats. */
export function statsFromEngine(s: Record<string, number | undefined>): Stats {
  const player = finite(s.CombinedDPS) ?? finite(s.TotalDPS);
  // A minion build's own damage is 0: its damage is the minion's (PoB's Minion output).
  const minion = finite(s.MinionDPS);
  return {
    dps: (player ?? 0) > 0 ? player : (minion ?? player),
    life: finite(s.Life),
    es: finite(s.EnergyShield),
    mana: finite(s.Mana),
    toughness: finite(s.TotalEHP),
    fire: finite(s.FireResist),
    cold: finite(s.ColdResist),
    lightning: finite(s.LightningResist),
    chaos: finite(s.ChaosResist),
  };
}

export function resistanceGapsFromEngine(s: Record<string, number | undefined>): ResistanceGaps {
  return {
    fire: finite(s.MissingFireResist),
    cold: finite(s.MissingColdResist),
    lightning: finite(s.MissingLightningResist),
    chaos: finite(s.MissingChaosResist),
  };
}

export function hasNewer(newer: NewerContent | undefined): newer is NewerContent {
  return !!newer && (newer.items.length > 0 || newer.gems.length > 0 || newer.passives > 0);
}

export function buildFromEngine(result: LoadResult, code: string, role: "character" | "target"): BuildView {
  const { summary } = result;
  const s = summary.stats;
  const ascendancy = summary.ascendancy && summary.ascendancy !== "None" ? summary.ascendancy : undefined;
  return {
    id: `engine-${role}-${code.length}-${code.slice(-12)}`,
    source: "engine",
    name:
      role === "character"
        ? summary.mainSkill
          ? `Your ${summary.mainSkill} build`
          : "Your character"
        : `${ascendancy ?? summary.className} ${summary.mainSkill ?? "build"}`,
    level: summary.level,
    className: summary.className,
    ascendancy,
    mainSkill: summary.mainSkill,
    treeVersion: summary.treeVersion,
    origin: "Pasted Path of Building code",
    stats: statsFromEngine(s),
    resistanceGaps: resistanceGapsFromEngine(s),
    allocated: result.nodes,
    gear: result.details ? gearFrom(result.details) : undefined,
    skills: result.details ? skillsFrom(result.details) : undefined,
    code,
    newer: hasNewer(result.newer) ? result.newer : undefined,
  };
}

/** Problems we can state from the numbers alone. */
export function problemsFor(build: BuildView): Problem[] {
  const out: Problem[] = [];
  const names = { fire: "Fire", cold: "Cold", lightning: "Lightning" } as const;
  for (const key of ["cold", "fire", "lightning"] as const) {
    const v = build.stats[key];
    const missing = resistanceGap(key, v, build.resistanceGaps ?? (build.source === "engine" ? {} : undefined));
    if (missing === undefined || missing <= 0) continue;
    const gap = Math.round(missing);
    out.push({
      id: key,
      severity: gap >= 30 ? "high" : "medium",
      title: `${names[key]} resistance is ${gap} percentage points below the cap`,
      detail:
        gap >= 30
          ? `${names[key]} hits deal far more damage than they should. Fix this before anything else.`
          : `${names[key]} damage hurts more than it should. Worth fixing soon.`,
      // The ranked plan's measured fix for this element, when it found one.
      fixStep: build.source === "engine" ? `rank-fix-${key}` : undefined,
    });
  }
  const chaos = build.stats.chaos;
  if (chaos !== undefined && chaos < 0) {
    out.push({
      id: "chaos",
      severity: "medium",
      title: "Chaos resistance is negative",
      detail: "Poison and chaos damage hit you harder than normal. Fix it later in the endgame.",
    });
  }
  return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "high" ? -1 : 1));
}

export function verdictFor(build: BuildView, problems: Problem[]): string {
  const who = build.source === "example" ? build.name : "Your character";
  const worst = problems[0];
  if (!worst) return `${who} has fire, cold and lightning resistance at the cap. Next, compare with a build you'd like to reach.`;
  if (worst.severity === "high") return `${who} has one urgent weakness: ${worst.title.toLowerCase()}. Fix that first, then work on damage.`;
  return `${who} is in decent shape. The biggest gap: ${worst.title.toLowerCase()}.`;
}
