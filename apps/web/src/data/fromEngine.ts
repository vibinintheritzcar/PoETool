// Turns the engine's build summary into the view model, and derives problems from it.
import type { Check, LoadResult, NewerContent } from "../engine/protocol.ts";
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

export function buildFromEngine(result: LoadResult, code: string, role: "character" | "target", example = false): BuildView {
  const { summary } = result;
  const s = summary.stats;
  const ascendancy = summary.ascendancy && summary.ascendancy !== "None" ? summary.ascendancy : undefined;
  return {
    id: `engine-${role}-${code.length}-${code.slice(-12)}`,
    source: "engine",
    name: example
      ? `Example ${ascendancy ?? summary.className}${summary.mainSkill ? ` (${summary.mainSkill})` : ""}`
      : role === "character"
        ? summary.mainSkill
          ? `Your ${summary.mainSkill} build`
          : "Your character"
        : `${ascendancy ?? summary.className} ${summary.mainSkill ?? "build"}`,
    level: summary.level,
    className: summary.className,
    ascendancy,
    mainSkill: summary.mainSkill,
    treeVersion: summary.treeVersion,
    context: summary.context,
    origin: example ? "Example build, calculated by Path of Building" : "Pasted Path of Building code",
    example: example || undefined,
    stats: statsFromEngine(s),
    resistanceGaps: resistanceGapsFromEngine(s),
    allocated: result.nodes,
    gear: result.details ? gearFrom(result.details) : undefined,
    skills: result.details ? skillsFrom(result.details) : undefined,
    code,
    newer: hasNewer(result.newer) ? result.newer : undefined,
    checkup: result.checkup,
    stages: result.stages,
  };
}

const list = (names: string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const whole = (n: number) => Math.round(n).toLocaleString("en");

/** A check-up finding in plain words. The condition is PoB's; only the wording is ours. */
export function checkupProblem(check: Check, level: number, index: number): Problem {
  const id = `checkup-${check.kind}-${index}`;
  switch (check.kind) {
    case "attribute":
      return {
        id,
        severity: "high",
        title: `Not enough ${check.attribute}${check.from ? ` for ${check.from}` : ""}`,
        detail: `It needs ${whole(check.need)} ${check.attribute} and you have ${whole(check.have)}. In the game it won't work until you have ${whole(check.need - check.have)} more, but Path of Building's numbers count it. Add ${check.attribute} from gear or passives, or swap it out.`,
      };
    case "reserved":
      return {
        id,
        severity: "high",
        title: `Your skills reserve more ${check.pool} than you have`,
        detail: `${whole(check.over)} ${check.pool} too much. In the game one of your reserving skills won't stay on, but Path of Building's numbers count all of them. Get more ${check.pool}, or turn one off.`,
      };
    case "cost":
      return {
        id,
        severity: "high",
        title: `Not enough ${check.pool} to use ${list(check.skills)}`,
        detail: `One use costs more ${check.pool} than you have left after reservations, so in the game you can't use it.`,
      };
    case "movement": {
      const slower = Math.round((1 - check.speed) * 100);
      return {
        id,
        severity: "medium",
        title: `You move ${slower}% slower than normal`,
        detail: "Usually from armour or a heavy weapon. Boots with movement speed make up for it, and everything in the game gets faster.",
      };
    }
    case "gem":
      return {
        id,
        severity: check.main ? "high" : "medium",
        title: `${check.skill} is a level ${check.gemLevel} gem; you can use level ${check.usable}`,
        detail: `At character level ${level} a higher-level gem does much more. Level it up with an Uncut Skill Gem of level ${check.usable}.`,
      };
  }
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
  for (const [i, check] of (build.checkup ?? []).entries()) out.push(checkupProblem(check, build.level, i));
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

// "Cold resistance is…" → "cold resistance is…", but skill and item names keep their capitals.
const lowerFirst = (s: string) => (/^(Fire|Cold|Lightning|Chaos|Not|Your|You)\b/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

export function verdictFor(build: BuildView, problems: Problem[]): string {
  const who = build.example ? "The example character" : "Your character";
  const worst = problems[0];
  if (!worst) return `${who} has fire, cold and lightning resistance at the cap. Next, compare with a build you'd like to reach.`;
  const urgent = problems.filter((p) => p.severity === "high").length;
  if (urgent > 1) return `${who} has ${urgent} urgent things to fix. Start with the first: ${lowerFirst(worst.title)}.`;
  if (worst.severity === "high") return `${who} has one urgent weakness: ${lowerFirst(worst.title)}. Fix that first, then work on damage.`;
  return `${who} is in decent shape. The biggest gap: ${lowerFirst(worst.title)}.`;
}
