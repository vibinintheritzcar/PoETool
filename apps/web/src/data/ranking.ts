// Ranked next steps: Path of Building measures every candidate change on the character, one at a
// time, and the best ones become the plan. No AI key needed (D13, D23).
//
// Candidates: every support gem that fits the main skill, nearby notables and keystones (and the
// target's own passives), the target's items slot by slot, and a resistance added to an equipped
// piece for each resistance below the cap. Each is measured alone on the unchanged character.
import type { ApplyChange, ApplyResult, RankOption, RankRequest, RankResult } from "../engine/protocol.ts";
import { SLOT_NAMES, pobSlot, resistanceGapsFromEngine } from "./fromEngine.ts";
import { PART_ICON, effectsOf, headlineFor, percentChange } from "./measured.ts";
import type { BuildView, Part, Stats, UpgradeStep } from "./types.ts";

export type Goal = "balanced" | "damage" | "toughness";
export const GOALS: { id: Goal; label: string }[] = [
  { id: "balanced", label: "Both" },
  { id: "damage", label: "More damage" },
  { id: "toughness", label: "Harder to kill" },
];

export type RankStage = RankRequest["kind"];
export const STAGE_LABEL: Record<RankStage, string> = {
  fixes: "resistance fixes",
  gems: "support gems",
  passives: "passives",
  gear: "your target's items",
};

/** One measured change, with its gains as percentages of where the character is now. */
export interface Candidate {
  step: UpgradeStep;
  kind: RankStage;
  /** Percent change in damage and in toughness (PoB's effective health). */
  dps: number;
  ehp: number;
  /** Passive points the change costs (1 for anything else). */
  cost: number;
  /** Candidates sharing a group are alternatives: only the best of them is shown. */
  group: string;
}

export interface Ranking {
  /** Which character and target this ranking measured. */
  key: string;
  candidates: Candidate[];
  /** How many changes PoB measured in all. */
  measured: number;
  /** Kinds that couldn't be measured, so the page can say so. */
  failed: RankStage[];
}

export interface RankEngine {
  call(method: "rank", code: string, request: RankRequest): Promise<RankResult>;
}

/** The most steps the plan shows, and the most of one kind. */
const MAX_STEPS = 8;
const MAX_PER_KIND = 3;
/** A change has to gain at least this much (percent, after the goal's weighting) to be a step. */
const MIN_GAIN = 1;
/** Passive gains count per point beyond this many points. */
const FREE_POINTS = 3;
/** Damage per second below which damage gains aren't ranked. */
const MIN_DPS = 10;
/** The resistance a fix asks for: a mid roll that's easy to find. */
const FIX_AMOUNT = 30;

/** The ranked gear step's id for a PoB slot ("Ring 1"), so other views can link to it. */
export const gearStepId = (pobSlot: string) => `rank-gear-${slug(pobSlot)}`;

export const rankingKey = (character: BuildView, target: BuildView | null) => `${character.id}|${target?.id ?? ""}`;

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const slotLabel = (pobSlot: string) => (SLOT_NAMES[pobSlot] ?? pobSlot).toLowerCase();
const ELEMENTS = { fire: "Fire", cold: "Cold", lightning: "Lightning" } as const;
type Element = keyof typeof ELEMENTS;

/** "Adds 30% damage", "adds 12% toughness but costs 4% damage", in plain words. */
export function gainSentence(dps: number, ehp: number): string {
  const up = [dps >= 0.5 && `${Math.round(dps)}% damage`, ehp >= 0.5 && `${Math.round(ehp)}% toughness`].filter(Boolean);
  const down = [dps <= -0.5 && `${Math.round(-dps)}% damage`, ehp <= -0.5 && `${Math.round(-ehp)}% toughness`].filter(Boolean);
  const gains = up.length ? `Adds ${up.join(" and ")}` : "Changes little";
  return down.length ? `${gains} but costs ${down.join(" and ")}` : gains;
}

/** The compact headline, with a trade-off when the other number drops. */
function headlineWithCost(before: Stats, effects: Stats, dps: number, ehp: number, fix: boolean): string {
  // Damage or toughness first: a resistance on a swapped item matters less than what it adds up to.
  const head =
    !fix && Math.max(dps, ehp) >= 1
      ? dps >= ehp
        ? `+${Math.round(dps)}% damage`
        : `+${Math.round(ehp)}% toughness`
      : headlineFor(before, effects);
  const loss = head.includes("damage") ? ehp : head.includes("toughness") ? dps : Math.min(dps, ehp);
  if (loss > -1) return head;
  return `${head}, −${Math.round(-loss)}% ${head.includes("damage") ? "toughness" : "damage"}`;
}

function measuredStep(before: RankResult["before"], option: RankOption, fix = false) {
  const m = effectsOf({ before, after: option.after });
  // Below this much damage a percentage means nothing (3 DPS to 5,000 is "+172,000%"): the main
  // skill isn't set up, so damage isn't ranked at all.
  const dps = (m.before.dps ?? 0) >= MIN_DPS ? percentChange(m.before, m.effects, "dps") : 0;
  const ehp = percentChange(m.before, m.effects, "toughness");
  return {
    m,
    dps,
    ehp,
    base: {
      effects: m.effects,
      measurement: { before: m.before, after: m.after, resistanceGaps: resistanceGapsFromEngine(option.after) },
      headline: headlineWithCost(m.before, m.effects, dps, ehp, fix),
      source: "engine" as const,
    },
  };
}

function gemCandidates(r: RankResult): Candidate[] {
  // Supports need a main skill PoB can name; without one there's nothing to support.
  if (!r.skill) return [];
  const skill = r.skill;
  const tried = r.options.length;
  return r.options.map((o) => {
    const { dps, ehp, base } = measuredStep(r.before, o);
    const name = o.name ?? "Support";
    return {
      kind: "gems",
      dps,
      ehp,
      cost: 1,
      // With full supports every option replaces the same gem, so they are alternatives.
      group: r.replaces ? "gem-replace" : `gem-${o.family ?? name}`,
      step: {
        ...base,
        id: `rank-gem-${slug(name)}`,
        kind: "gem",
        title: r.replaces ? `Swap ${r.replaces} for ${name}` : `Add ${name} to ${skill}`,
        why:
          `${gainSentence(dps, ehp)} to ${skill}, for one support gem. ` +
          (r.replaces
            ? `Its support sockets are full, so it replaces ${r.replaces}, the support that adds least. `
            : `It needs a free support socket on ${skill}. `) +
          `Path of Building tried all ${plural(tried, "support")} that fit.`,
        touches: r.skill,
        change: { kind: "gem", skill, add: name, remove: r.replaces },
        parts: [
          {
            qty: 1,
            name,
            lines: [`Support for ${skill}`, r.replaces ? `Replaces ${r.replaces}` : "Goes in a free support socket"],
            tone: "gem",
            icon: "gem",
          },
        ],
        checkNote: `Measured in Path of Building with ${name} at its usual level on ${skill}${r.replaces ? `, in place of ${r.replaces}` : ""}.`,
      },
    };
  });
}

function passiveCandidates(r: RankResult): Candidate[] {
  return r.options.map((o) => {
    const { dps, ehp, base } = measuredStep(r.before, o);
    const name = o.name ?? "Passive";
    const cost = o.cost ?? 1;
    const points = o.ascendancy ? plural(cost, "ascendancy point") : plural(cost, "passive point");
    const stats = Array.isArray(o.stats) ? o.stats : [];
    const parts: Part[] = [
      {
        qty: cost,
        name: o.ascendancy ? "Ascendancy points" : "Passive points",
        lines: [cost > 1 ? `${cost - 1} on the way, then ${name}` : `Straight onto ${name}`],
        tone: "passive",
        icon: "points",
      },
      { qty: 1, name, lines: stats, tone: "passive", icon: "notable" },
    ];
    return {
      kind: "passives",
      dps,
      ehp,
      cost,
      group: `passive-${o.id}`,
      step: {
        ...base,
        id: `rank-passive-${o.id}`,
        kind: "passive",
        title: `${o.keystone ? `Take the ${name} keystone` : `Take ${name}`} (${points})`,
        why: `${gainSentence(dps, ehp)} for ${points}.${o.target ? " Your target build takes it too." : ""}${o.keystone ? " Keystones change how your character works: read it before you take it." : ""}`,
        passiveTarget: o.id,
        change: o.id !== undefined ? { kind: "passive", id: o.id } : undefined,
        parts,
        checkNote: `Measured in Path of Building with all ${plural(cost, "passive")} on the path allocated.`,
      },
    };
  });
}

function gearCandidates(r: RankResult, target: BuildView | null, level: number): Candidate[] {
  return r.options
    .filter((option) => option.requiresLevel === undefined || option.requiresLevel <= level)
    .map((o) => {
      const { dps, ehp, base } = measuredStep(r.before, o);
      const slot = o.slot ?? "";
      const where = slotLabel(slot);
      const unique = o.rarity === "UNIQUE" || o.rarity === "RELIC";
      const theirs = target?.gear?.find((g) => g.slot === (SLOT_NAMES[slot] ?? slot));
      const itemName = unique ? (o.name ?? "the unique") : (o.base ?? "item");
      return {
        kind: "gear",
        dps,
        ehp,
        cost: 1,
        group: `gear-${slot}`,
        step: {
          ...base,
          id: gearStepId(slot),
          kind: "gear",
          change: theirs?.raw ? { kind: "item", slot, raw: theirs.raw } : undefined,
          trade: o.base ? { type: o.base, name: unique ? o.name : undefined } : undefined,
          title: unique
            ? `Wear ${itemName} like your target`
            : `Get ${/s$/.test(where) ? "" : /^[aeiou]/.test(where) ? "an " : "a "}${where} like your target's`,
          why:
            `${gainSentence(dps, ehp)}. Your target wears ${unique ? itemName : `a ${(o.rarity ?? "rare").toLowerCase()} ${itemName}`} here; ` +
            `Path of Building measured it in place of ${o.replaces ? `your ${o.replaces}` : "your empty slot"}.` +
            (unique ? "" : " Other items need their own measurement."),
          touches: SLOT_NAMES[slot] ?? slot,
          parts: [
            {
              qty: 1,
              name: unique ? itemName : `${itemName}, ${where}`,
              lines: [...(o.requiresLevel ? [`Requires level ${o.requiresLevel}`] : []), ...(theirs?.mods.slice(0, 8) ?? [])],
              tone: "rare",
              icon: PART_ICON[slot] ?? "body",
            },
          ],
          checkNote: `Measured in Path of Building with your target's exact item${o.replaces ? `, in place of your ${o.replaces}` : ""}.`,
        },
      };
    });
}

function fixCandidates(r: RankResult, gaps: Partial<Record<Element, number>>): Candidate[] {
  return r.options.flatMap((o) => {
    const element = (o.element ?? "").toLowerCase() as Element;
    if (!(element in ELEMENTS)) return [];
    const { dps, ehp, base } = measuredStep(r.before, o, true);
    const slot = o.slot ?? "";
    const where = slotLabel(slot);
    const gap = Math.round(gaps[element] ?? 0);
    const line = o.line ?? `+${o.amount}% to ${ELEMENTS[element]} Resistance`;
    return [
      {
        kind: "fixes" as const,
        dps,
        ehp,
        cost: 1,
        group: `fix-${element}`,
        step: {
          ...base,
          id: `rank-fix-${element}`,
          kind: "gear" as const,
          title: `Add ${element} resistance to your ${where}`,
          why:
            `Your ${element} resistance is ${gap} points below the cap, so ${element} hits hurt more than they should. ` +
            `The measurement adds ${line} to your ${where}. Check whether you can obtain those mods together.`,
          touches: SLOT_NAMES[slot] ?? slot,
          change: { kind: "fix", slot, line },
          trade: o.base ? { type: o.base } : undefined,
          parts: [
            {
              qty: 1,
              name: `${o.base ?? "Rare item"}, ${where}`,
              lines: [line, "Plus the mods your current one has"],
              tone: "rare" as const,
              icon: PART_ICON[slot] ?? "body",
            },
          ],
          checkNote: `Measured in Path of Building as your ${where} with ${line} added to its mods.`,
        },
      },
    ];
  });
}

/** Supports are many (up to ~230): measure them in chunks so hover tooltips aren't kept waiting. */
const GEM_CHUNK = 60;

async function rankInChunks(engine: RankEngine, code: string, request: RankRequest): Promise<RankResult> {
  if (request.kind !== "gems") return engine.call("rank", code, request);
  const first = await engine.call("rank", code, { kind: "gems", from: 1, count: GEM_CHUNK });
  const options = [...first.options];
  for (let from = GEM_CHUNK + 1; from <= (first.total ?? 0); from += GEM_CHUNK) {
    const next = await engine.call("rank", code, { kind: "gems", from, count: GEM_CHUNK });
    options.push(...next.options);
  }
  return { ...first, options };
}

/**
 * Measures every kind of candidate on the character, kind by kind so the page can show progress.
 * A kind that fails is skipped and reported; the others still rank.
 */
export async function measureCandidates(
  engine: RankEngine,
  character: BuildView,
  target: BuildView | null,
  onStage?: (stage: RankStage) => void,
): Promise<Ranking> {
  const code = character.code;
  if (!code) throw new Error("Ranking needs a character opened from a Path of Building code.");
  const candidates: Candidate[] = [];
  const failed: RankStage[] = [];
  let measured = 0;

  const gaps: Partial<Record<Element, number>> = {};
  for (const e of Object.keys(ELEMENTS) as Element[]) {
    const gap = character.resistanceGaps?.[e];
    if (gap !== undefined && gap > 0) gaps[e] = gap;
  }
  const own = new Set(character.allocated ?? []);
  const sameTree = !!target && (!target.treeVersion || !character.treeVersion || target.treeVersion === character.treeVersion);
  const targetNodes = sameTree ? (target?.allocated ?? []).filter((id) => !own.has(id)) : [];
  const targetGear = (target?.gear ?? []).filter((g) => g.raw).map((g) => ({ slot: pobSlot(g.slot), raw: g.raw! }));

  const stages: { stage: RankStage; request: RankRequest | null; read: (r: RankResult) => Candidate[] }[] = [
    {
      stage: "fixes",
      request: Object.keys(gaps).length
        ? {
            kind: "fixes",
            fixes: Object.entries(gaps).map(([e, gap]) => ({
              element: ELEMENTS[e as Element],
              amount: Math.min(Math.ceil(gap!), FIX_AMOUNT),
            })),
          }
        : null,
      read: (r) => fixCandidates(r, gaps),
    },
    { stage: "gems", request: { kind: "gems" }, read: gemCandidates },
    { stage: "passives", request: { kind: "passives", maxCost: 8, target: targetNodes }, read: passiveCandidates },
    {
      stage: "gear",
      request: targetGear.length ? { kind: "gear", gear: targetGear } : null,
      read: (r) => gearCandidates(r, target, character.level),
    },
  ];
  for (const { stage, request, read } of stages) {
    if (!request) continue;
    onStage?.(stage);
    try {
      const r = await rankInChunks(engine, code, request);
      measured += r.options.length;
      candidates.push(...read(r));
    } catch (err) {
      console.warn(`POETool: couldn't measure ${STAGE_LABEL[stage]}`, err);
      failed.push(stage);
    }
  }
  return { key: rankingKey(character, target), candidates, measured, failed };
}

/** How much a candidate is worth for a goal, in weighted percent. */
export function scoreFor(c: Candidate, goal: Goal): number {
  const main = goal === "damage" ? c.dps : goal === "toughness" ? c.ehp : c.dps + c.ehp;
  const other = goal === "damage" ? c.ehp : goal === "toughness" ? c.dps : 0;
  // Losses on the other number count in full; gains on it only break ties.
  const score = main + (other < 0 ? other : other * 0.1);
  return c.cost > FREE_POINTS ? (score * FREE_POINTS) / c.cost : score;
}

/**
 * The plan: resistance fixes first (they protect everything else), then the best changes for the
 * goal, at most three of a kind, alternatives collapsed to the best one.
 */
export function chooseSteps(ranking: Ranking, goal: Goal): UpgradeStep[] {
  const resGain = (c: Candidate) => Math.max(c.step.effects.fire ?? 0, c.step.effects.cold ?? 0, c.step.effects.lightning ?? 0);
  const fixes = ranking.candidates.filter((c) => c.kind === "fixes" && resGain(c) > 0).sort((a, b) => resGain(b) - resGain(a));
  const scored = ranking.candidates
    .filter((c) => c.kind !== "fixes")
    .map((c) => ({ c, score: scoreFor(c, goal) }))
    // The goal's own number has to move: a pure damage gem isn't a toughness step.
    .filter(({ c, score }) => score >= MIN_GAIN && (goal === "damage" ? c.dps : goal === "toughness" ? c.ehp : c.dps + c.ehp) >= MIN_GAIN)
    .sort((a, b) => b.score - a.score || a.c.step.id.localeCompare(b.c.step.id));
  const picked: Candidate[] = [...fixes];
  const groups = new Set<string>();
  const perKind = new Map<RankStage, number>();
  for (const { c } of scored) {
    if (picked.length >= MAX_STEPS) break;
    if (groups.has(c.group) || (perKind.get(c.kind) ?? 0) >= MAX_PER_KIND) continue;
    groups.add(c.group);
    perKind.set(c.kind, (perKind.get(c.kind) ?? 0) + 1);
    picked.push(c);
  }
  return picked.map((c) => ({ ...c.step, headline: goalHeadline(c, goal) }));
}

/** The headline leads with the goal's own number, then any other gain. */
function goalHeadline(c: Candidate, goal: Goal): string {
  if (c.kind === "fixes" || goal === "balanced") return c.step.headline;
  const [first, second, firstName, secondName] =
    goal === "damage" ? [c.dps, c.ehp, "damage", "toughness"] : [c.ehp, c.dps, "toughness", "damage"];
  const head = `+${Math.round(first)}% ${firstName}`;
  if (second <= -1) return `${head}, −${Math.round(-second)}% ${secondName}`;
  if (second >= 1) return `${head}, +${Math.round(second)}% ${secondName}`;
  return head;
}

/** Two plan steps that do clearly more together than apart (M5, D31). */
export interface Pair {
  ids: [string, string];
  titles: [string, string];
  /** Percent change of each alone, and of both applied together in PoB. */
  alone: [{ dps: number; ehp: number }, { dps: number; ehp: number }];
  together: { dps: number; ehp: number };
}

export interface PairEngine {
  call(method: "apply", code: string, changes: ApplyChange[]): Promise<ApplyResult>;
}

/** How many top steps are paired (4 gives 6 pairs), and the extra gain a pair must show. */
const PAIR_TOP = 4;
const PAIR_MARGIN = 5;

/** What two independent percentage gains compound to, with no interaction: 20% and 20% make 44%. */
export const compound = (a: number, b: number) => ((1 + a / 100) * (1 + b / 100) - 1) * 100;

/**
 * Measures the top few plan steps two at a time with `apply`, and keeps a pair when it beats what
 * the two would compound to on their own by PAIR_MARGIN points of damage or toughness. Ordinary
 * compounding isn't a synergy; an interaction (a keystone and the support it enables) is.
 */
export async function measurePairs(engine: PairEngine, code: string, ranking: Ranking): Promise<Pair[]> {
  const top = chooseSteps(ranking, "balanced")
    .filter((s) => s.change)
    .map((s) => ranking.candidates.find((c) => c.step.id === s.id)!)
    .filter((c) => c && c.kind !== "fixes")
    .slice(0, PAIR_TOP);
  const pairs: Pair[] = [];
  for (let i = 0; i < top.length; i++) {
    for (let k = i + 1; k < top.length; k++) {
      const [a, b] = [top[i]!, top[k]!];
      try {
        const r = await engine.call("apply", code, [a.step.change!, b.step.change!]);
        if (r.skipped.length) continue;
        const m = effectsOf(r);
        const dps = (m.before.dps ?? 0) >= MIN_DPS ? percentChange(m.before, m.effects, "dps") : 0;
        const ehp = percentChange(m.before, m.effects, "toughness");
        const extra = Math.max(dps - compound(a.dps, b.dps), ehp - compound(a.ehp, b.ehp));
        if (extra >= PAIR_MARGIN) {
          pairs.push({
            ids: [a.step.id, b.step.id],
            titles: [a.step.title, b.step.title],
            alone: [
              { dps: a.dps, ehp: a.ehp },
              { dps: b.dps, ehp: b.ehp },
            ],
            together: { dps, ehp },
          });
        }
      } catch (err) {
        console.warn("POETool: couldn't measure a pair of steps", err);
      }
    }
  }
  const gain = (p: Pair) =>
    Math.max(p.together.dps - compound(p.alone[0].dps, p.alone[1].dps), p.together.ehp - compound(p.alone[0].ehp, p.alone[1].ehp));
  return pairs.sort((x, y) => gain(y) - gain(x)).slice(0, 2);
}
