// Mod tiers for items pasted with plain Ctrl+C: matches each explicit line to the prefix or suffix
// that rolled it (public/data/mod-tiers.json, built by tools/data/mods.mjs from RePoE) and gives
// its tier (T1 is the best the item's base can roll) and roll range. A line that could be more than
// one mod, or no mod, gets nothing: no guesses. Items copied with Ctrl+Alt+C keep the game's tiers.
import type { ParsedItem, ParsedMod } from "./parse.ts";

export interface ModTierData {
  built: string;
  bases: Record<string, number>;
  texts: string[];
  spawns: number[][];
  /** [ladder, affix (0 prefix, 1 suffix), level, text, spawn, min1, max1, …], highest level first per ladder. */
  mods: number[][];
}

export interface ModTier {
  tier: number;
  /** How many tiers this base can roll, so "T2 of 8". */
  of: number;
  affix: "prefix" | "suffix";
  /** The roll range of each number on this line. */
  ranges: [number, number][];
}

const TIER_KINDS = new Set<ParsedMod["kind"]>(["explicit", "fractured", "desecrated"]);
const NUMBER_SOURCE = "([+-]?\\d+(?:\\.\\d+)?)";
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface Line {
  /** Index into data.mods. */
  mod: number;
  /** Which of the mod's lines this is. */
  line: number;
  /** Ranges of this line's numbers. */
  ranges: [number, number][];
}

/** Compiled once per data file: each text shape as one regex per line. */
const compiled = new WeakMap<ModTierData, RegExp[][]>();
function shapes(data: ModTierData): RegExp[][] {
  let hit = compiled.get(data);
  if (!hit) {
    hit = data.texts.map((text) =>
      text.split("\n").map((line) => new RegExp(`^${line.split("#").map(escape).join(NUMBER_SOURCE)}$`, "i")),
    );
    compiled.set(data, hit);
  }
  return hit;
}

/** The base type's entry: the base line, or for magic items the longest base name inside the name. */
export function findTierBase(data: ModTierData, item: ParsedItem): number | undefined {
  if (item.baseType && item.baseType in data.bases) return data.bases[item.baseType];
  if (item.name in data.bases) return data.bases[item.name];
  let best: string | undefined;
  for (const name of Object.keys(data.bases)) {
    if (item.name.includes(name) && (!best || name.length > best.length)) best = name;
  }
  return best === undefined ? undefined : data.bases[best];
}

/** Each matching (mod, line) for one pasted line, with its numbers inside the mod's ranges. */
function candidates(data: ModTierData, regexes: RegExp[][], mods: number[], text: string): Line[] {
  const out: Line[] = [];
  for (const index of mods) {
    const row = data.mods[index];
    const lines = regexes[row[3]];
    let offset = 5;
    lines.forEach((regex, line) => {
      const count = data.texts[row[3]].split("\n")[line].split("#").length - 1;
      const ranges: [number, number][] = [];
      for (let i = 0; i < count; i++) ranges.push([row[offset + i * 2], row[offset + i * 2 + 1]]);
      offset += count * 2;
      const m = text.match(regex);
      if (!m) return;
      const values = m.slice(1).map(Number);
      if (values.every((v, i) => v >= Math.min(...ranges[i]) && v <= Math.max(...ranges[i]))) out.push({ mod: index, line, ranges });
    });
  }
  return out;
}

/**
 * Tiers for the item's explicit lines, by index into item.mods. Empty when the item already has the
 * game's tiers (Ctrl+Alt+C), isn't magic or rare, or its base isn't known.
 */
export function modTiers(data: ModTierData, item: ParsedItem): Map<number, ModTier> {
  const result = new Map<number, ModTier>();
  if (item.rarity !== "Magic" && item.rarity !== "Rare") return result;
  if (item.mods.some((m) => m.tier !== undefined || m.affix)) return result;
  const kind = findTierBase(data, item);
  if (kind === undefined) return result;

  const rollable: number[] = [];
  data.mods.forEach((row, i) => {
    if (data.spawns[row[4]].includes(kind)) rollable.push(i);
  });
  const regexes = shapes(data);
  const lines = item.mods.map((m) => (TIER_KINDS.has(m.kind) ? candidates(data, regexes, rollable, m.text) : []));

  // A mod with several lines only counts when every one of its lines is on the item.
  const lineCount = (mod: number) => data.texts[data.mods[mod][3]].split("\n").length;
  const present = (mod: number) => {
    const needed = lineCount(mod);
    const seen = new Set<number>();
    for (const found of lines) for (const c of found) if (c.mod === mod) seen.add(c.line);
    return seen.size === needed;
  };

  lines.forEach((found, i) => {
    const kept = found.filter((c) => present(c.mod));
    if (!kept.length) return;
    // Only one mod (or tiers of one ladder with the same numbers) may explain the line.
    const mods = new Set(kept.map((c) => c.mod));
    if (mods.size !== 1) return;
    const c = kept[0];
    const row = data.mods[c.mod];
    const ladder = rollable.filter((index) => data.mods[index][0] === row[0]);
    result.set(i, {
      tier: ladder.indexOf(c.mod) + 1,
      of: ladder.length,
      affix: row[1] === 0 ? "prefix" : "suffix",
      ranges: c.ranges,
    });
  });
  return result;
}

/** "40–49", or "1–2 to 8–10" for a line with two numbers; "" when the numbers can't roll. */
export function formatRanges(ranges: [number, number][]): string {
  const rolling = ranges.filter(([a, b]) => a !== b);
  if (!rolling.length) return "";
  return ranges.map(([a, b]) => (a === b ? `${a}` : `${Math.min(a, b)}–${Math.max(a, b)}`)).join(" to ");
}

/** One line per explicit mod with its tier, for the AI: "+40 to maximum Life: prefix, tier 5 of 8 (40–59)". */
export function describeTiers(item: ParsedItem, tiers: Map<number, ModTier>): string[] {
  const out: string[] = [];
  item.mods.forEach((mod, i) => {
    const t = tiers.get(i);
    if (!t) return;
    const range = formatRanges(t.ranges);
    out.push(`${mod.text}: ${t.affix}, tier ${t.tier} of ${t.of}${range ? ` (rolls ${range})` : ""}`);
  });
  return out;
}
