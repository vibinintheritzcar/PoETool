// Game data from public/data/ (built by tools/data/build-data.mjs from RePoE). Each file is
// fetched once, on first use, and kept in memory.
import type { ModTierData } from "../items/modTiers.ts";

export interface BaseItem {
  c: string;
  w?: number;
  h?: number;
  art?: string;
  lvl?: number;
  str?: number;
  dex?: number;
  int?: number;
  props?: Record<string, number | { min: number; max: number }>;
  implicits?: string[];
  desc?: string;
}

export interface UniqueItem {
  c: string;
  w?: number;
  h?: number;
  art?: string;
}

export interface ItemData {
  built: string;
  classes: Record<string, string>;
  bases: Record<string, BaseItem>;
  uniques: Record<string, UniqueItem>;
}

export interface GemSummary {
  id: string;
  color?: "r" | "g" | "b" | "w";
  type: "active" | "spirit" | "support";
  tags?: string[];
  icon?: string;
  text?: string;
}

export interface GemLevel {
  cost?: Record<string, number>;
  cooldown?: number;
  reservation?: Record<string, number>;
  uses?: number;
}

export interface GemStatSet {
  label?: string;
  static?: string[];
  quality?: string[];
  levels?: Record<string, string[]>;
}

export interface GemDetail {
  name: string;
  description?: string;
  support?: string;
  types?: string[];
  castTime?: number;
  costMultiplier?: number;
  reservation?: Record<string, number>;
  levels?: Record<string, GemLevel>;
  sets?: GemStatSet[];
}

export interface Augment {
  type?: string;
  lvl?: number;
  limit?: string;
  effects: Record<string, string[]>;
}

export interface Keyword {
  term: string;
  def: string;
}

const cache = new Map<string, Promise<unknown>>();

function load<T>(path: string): Promise<T> {
  let hit = cache.get(path);
  if (!hit) {
    hit = fetch(`/data/${path}`).then((res) => {
      if (!res.ok) throw new Error(`Couldn't load ${path} (HTTP ${res.status})`);
      return res.json();
    });
    hit.catch(() => cache.delete(path));
    cache.set(path, hit);
  }
  return hit as Promise<T>;
}

export const loadItems = () => load<ItemData>("items.json");
export const loadGems = () => load<{ built: string; gems: Record<string, GemSummary> }>("gems.json").then((d) => d.gems);
export const loadGem = (id: string) => load<GemDetail>(`gems/${encodeURIComponent(id)}.json`);
export const loadAugments = () => load<{ augments: Record<string, Augment> }>("augments.json").then((d) => d.augments);
/** Prefixes and suffixes with their ranges (mod-tiers.json, about 30 KB gzipped): only fetched for a pasted magic or rare item. */
export const loadModTiers = () => load<ModTierData>("mod-tiers.json");
export const loadKeywords = () => load<{ keywords: Record<string, Keyword> }>("keywords.json").then((d) => d.keywords);

/** A picture from the game files, fetched and cached by the Worker (worker/index.ts). */
export const artUrl = (path: string | undefined) => (path ? `/api/art/${path}` : undefined);

/** Finds a gem by name, ignoring case. */
export function findGem(gems: Record<string, GemSummary>, name: string): [string, GemSummary] | undefined {
  const exact = gems[name];
  if (exact) return [name, exact];
  const lower = name.toLowerCase();
  return Object.entries(gems).find(([n]) => n.toLowerCase() === lower);
}

/** The base type behind a pasted item: the base line, or for magic and normal items the longest
 * base name inside the item's name ("Glowing Withered Wand of the Spark" → "Withered Wand"). */
export function findBase(data: ItemData, name: string, baseType?: string): [string, BaseItem] | undefined {
  if (baseType && data.bases[baseType]) return [baseType, data.bases[baseType]];
  if (data.bases[name]) return [name, data.bases[name]];
  let best: [string, BaseItem] | undefined;
  for (const entry of Object.entries(data.bases)) {
    if (name.includes(entry[0]) && (!best || entry[0].length > best[0].length)) best = entry;
  }
  return best;
}
