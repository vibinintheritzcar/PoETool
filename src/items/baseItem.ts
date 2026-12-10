// Turns a base type from the game data into the same shape as a pasted item, so one tooltip can
// show both ("what does a Lazuli Ring look like?" and "here's my ring").
import type { BaseItem } from "../data/gameData.ts";
import type { ParsedItem, ParsedProperty } from "./parse.ts";

const range = (v: number | { min: number; max: number } | undefined) =>
  v === undefined ? undefined : typeof v === "number" ? v : v.min === v.max ? v.min : `${v.min}-${v.max}`;
const num = (v: number | { min: number; max: number } | undefined) =>
  v === undefined ? undefined : typeof v === "number" ? v : v.max;

export function baseProperties(base: BaseItem): ParsedProperty[] {
  const p = base.props ?? {};
  const out: ParsedProperty[] = [];
  const add = (label: string, value: string | number | undefined) => {
    if (value !== undefined && value !== "" && value !== 0) out.push({ label, value: String(value) });
  };
  if (p.physical_damage_min !== undefined) add("Physical Damage", `${num(p.physical_damage_min)}-${num(p.physical_damage_max)}`);
  if (p.critical_strike_chance !== undefined) add("Critical Hit Chance", `${((num(p.critical_strike_chance) ?? 0) / 100).toFixed(2)}%`);
  if (p.attack_time !== undefined) add("Attacks per Second", (1000 / (num(p.attack_time) ?? 1000)).toFixed(2));
  if (p.block !== undefined) add("Block Chance", `${range(p.block)}%`);
  add("Armour", range(p.armour));
  add("Evasion Rating", range(p.evasion));
  add("Energy Shield", range(p.energy_shield));
  if (p.life_per_use !== undefined) add("Recovers Life", range(p.life_per_use));
  if (p.mana_per_use !== undefined) add("Recovers Mana", range(p.mana_per_use));
  if (p.duration !== undefined) add("Over", `${((num(p.duration) ?? 0) / 1000).toFixed(2)} seconds`);
  if (p.charges_per_use !== undefined) add("Consumes", `${range(p.charges_per_use)} of ${range(p.charges_max)} Charges on use`);
  if (p.stack_size !== undefined && base.c !== "StackableCurrency") add("Stack Size", range(p.stack_size));
  return out;
}

export function baseToItem(name: string, base: BaseItem, className?: string): ParsedItem {
  return {
    itemClass: className,
    rarity: base.c === "StackableCurrency" ? "Currency" : "Normal",
    name,
    tags: [],
    properties: baseProperties(base),
    requirements: { level: base.lvl, str: base.str, dex: base.dex, int: base.int },
    mods: (base.implicits ?? []).map((text) => ({ text, kind: "implicit" as const })),
    description: base.desc ? [base.desc] : [],
    flavour: [],
    corrupted: false,
    unidentified: false,
    mirrored: false,
    sanctified: false,
  };
}

/** A unique from the wiki snapshot as a pasted item: requirements and stats (rolls shown as ranges). */
export function uniqueToItem(
  name: string,
  wiki: { base?: string; lvl?: number; implicits?: string[]; explicits?: string[]; flavour?: string[] },
  base?: BaseItem,
  className?: string,
): ParsedItem {
  const item = base && wiki.base ? baseToItem(wiki.base, base, className) : undefined;
  return {
    itemClass: className,
    rarity: "Unique",
    name,
    baseType: wiki.base,
    tags: [],
    // Base properties are left out: the unique's own mods change them (more armour, more damage).
    properties: [],
    requirements: { ...item?.requirements, level: wiki.lvl ?? item?.requirements.level },
    mods: [
      ...(wiki.implicits ?? []).map((text) => ({ text, kind: "implicit" as const })),
      ...(wiki.explicits ?? []).map((text) => ({ text, kind: "explicit" as const })),
    ],
    description: [],
    flavour: wiki.flavour ?? [],
    corrupted: false,
    unidentified: false,
    mirrored: false,
    sanctified: false,
  };
}
