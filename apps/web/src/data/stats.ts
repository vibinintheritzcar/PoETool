// Every stat the UI shows: its plain-language name, PoB's own name, and what it means.
import type { Resistance, ResistanceGaps, StatKey, Stats } from "./types.ts";

export interface StatDef {
  key: StatKey;
  plain: string;
  /** A shorter plain name for tight spaces, like the phone compare strip. */
  short?: string;
  pob: string;
  explain: string;
  percent?: boolean;
  element?: "fire" | "cold" | "lightning" | "chaos";
}

export const RESIST_CAP = 75;

export const STATS: Record<StatKey, StatDef> = {
  dps: {
    key: "dps",
    plain: "Damage per second",
    short: "Damage",
    pob: "Combined DPS",
    explain: "How much damage your main skill deals each second, counting every bonus you have.",
  },
  life: {
    key: "life",
    plain: "Life",
    pob: "Life",
    explain: "Your health. When it reaches zero, you die.",
  },
  es: {
    key: "es",
    plain: "Energy shield",
    pob: "Energy Shield",
    explain: "A second health bar on top of life. Hits drain it first, and it refills if you avoid damage for a moment.",
  },
  mana: {
    key: "mana",
    plain: "Mana",
    pob: "Mana",
    explain: "What your skills cost to use. Running out means you can't cast.",
  },
  toughness: {
    key: "toughness",
    plain: "Toughness",
    pob: "Effective Hit Pool",
    explain:
      "How much damage you can take before dying. It counts life and energy shield, then stretches them by your resistances and other defences.",
  },
  fire: { key: "fire", plain: "Fire resistance", pob: "Fire Resistance", percent: true, element: "fire", explain: "Reduces fire damage you take up to your fire resistance cap." },
  cold: { key: "cold", plain: "Cold resistance", pob: "Cold Resistance", percent: true, element: "cold", explain: "Reduces cold damage you take up to your cold resistance cap." },
  lightning: { key: "lightning", plain: "Lightning resistance", pob: "Lightning Resistance", percent: true, element: "lightning", explain: "Reduces lightning damage you take up to your lightning resistance cap." },
  chaos: { key: "chaos", plain: "Chaos resistance", pob: "Chaos Resistance", percent: true, element: "chaos", explain: "Reduces chaos damage you take, from poison and some bosses. It starts at 0% and can go negative." },
};

export const MAIN_STATS: StatKey[] = ["dps", "life", "es", "toughness"];
export const RESISTS: Resistance[] = ["fire", "cold", "lightning", "chaos"];

/** Real builds provide PoB's gap to the cap. The sample has a fixed cap. */
export function resistanceGap(stat: Resistance, value: number | undefined, gaps?: ResistanceGaps): number | undefined {
  if (value === undefined) return undefined;
  return gaps ? gaps[stat] : Math.max(0, RESIST_CAP - value);
}

export const label = (key: StatKey) => STATS[key].plain;
/** Path of Building's own name, when it's more than a change of capitals ("Combined DPS"). */
export const pobName = (key: StatKey) => (STATS[key].pob.toLowerCase() === STATS[key].plain.toLowerCase() ? null : STATS[key].pob);

export function formatStat(key: StatKey, value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "–";
  if (STATS[key].percent) return `${value < 0 ? "−" : ""}${Math.abs(Math.round(value))}%`;
  return Math.round(value).toLocaleString("en-US");
}

/** Adds absolute stat changes together. */
export function addStats(base: Stats, ...changes: Stats[]): Stats {
  const out: Stats = { ...base };
  for (const change of changes) {
    for (const [k, v] of Object.entries(change) as [StatKey, number][]) {
      out[k] = (out[k] ?? 0) + v;
    }
  }
  return out;
}

/** "+38%" style relative change, or "+35%" points for resistances. */
export function describeChange(key: StatKey, before: number, after: number): string {
  if (STATS[key].percent) {
    const pts = Math.round(after - before);
    return `${pts >= 0 ? "+" : "−"}${Math.abs(pts)}%`;
  }
  if (!before) return `${after >= 0 ? "+" : "−"}${Math.abs(Math.round(after)).toLocaleString("en-US")}`;
  const pct = Math.round(((after - before) / before) * 100);
  return `${pct >= 0 ? "+" : "−"}${Math.abs(pct)}%`;
}
