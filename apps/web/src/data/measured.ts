// Turns a Path of Building measurement (stats before and after one change) into what a step shows.
// Shared by the ranked next steps and AI advice.
import { statsFromEngine } from "./fromEngine.ts";
import { STATS } from "./stats.ts";
import type { Part, StatKey, Stats } from "./types.ts";

type EngineStats = Record<string, number | undefined>;

/** Stat changes worth showing: anything that moved by at least half a point. */
export function effectsOf(r: { before: EngineStats; after: EngineStats }): { before: Stats; after: Stats; effects: Stats } {
  const before = statsFromEngine(r.before);
  const after = statsFromEngine(r.after);
  const effects: Stats = {};
  for (const k of Object.keys(STATS) as StatKey[]) {
    const d = (after[k] ?? 0) - (before[k] ?? 0);
    if (Math.abs(d) >= 0.5) effects[k] = d;
  }
  return { before, after, effects };
}

/** A stat's change as a percentage of where it was. */
export const percentChange = (before: Stats, effects: Stats, k: StatKey) => ((effects[k] ?? 0) / Math.max(before[k] ?? 0, 1)) * 100;

const ELEMENT = { fire: "fire", cold: "cold", lightning: "lightning", chaos: "chaos" } as const;

/** The one change that matters most, for the step's compact line. */
export function headlineFor(before: Stats, effects: Stats): string {
  for (const k of ["fire", "cold", "lightning"] as const) {
    const d = effects[k] ?? 0;
    if (d > 0) return `+${Math.round(d)}% ${ELEMENT[k]} res`;
  }
  const options = [
    { pct: percentChange(before, effects, "dps"), text: "damage" },
    { pct: percentChange(before, effects, "toughness"), text: "toughness" },
    { pct: percentChange(before, effects, "life"), text: "life" },
    { pct: percentChange(before, effects, "es"), text: "energy shield" },
  ].sort((a, b) => b.pct - a.pct);
  const best = options[0];
  if (best && best.pct >= 0.5) return `+${Math.round(best.pct)}% ${best.text}`;
  const chaos = effects.chaos ?? 0;
  if (chaos > 0) return `+${Math.round(chaos)}% chaos res`;
  return "No gain measured";
}

export const PART_ICON: Record<string, Part["icon"]> = { "Ring 1": "ring", "Ring 2": "ring", "Ring 3": "ring", Amulet: "amulet" };
