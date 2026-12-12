// The class and ascendancy choices for the character card, from the newest patch's ascendancy
// trees (public/data/ascendancies.json), so a patch's new ascendancy appears without code changes.
import { groupByClass, loadAscendancies } from "../ascendancies/data.ts";

export interface ClassChoice {
  className: string;
  ascendancies: string[];
}

/** The 1.0 classes, shown until the data has loaded (or if it can't). */
export const FALLBACK_CLASSES: ClassChoice[] = [
  ["Warrior", "Smith of Kitava", "Titan", "Warbringer"],
  ["Monk", "Acolyte of Chayula", "Invoker", "Martial Artist"],
  ["Ranger", "Deadeye", "Pathfinder"],
  ["Huntress", "Amazon", "Ritualist", "Spirit Walker"],
  ["Mercenary", "Gemling Legionnaire", "Tactician", "Witchhunter"],
  ["Duelist", "Knight", "Master at Arms"],
  ["Shadow", "Assassin", "Infiltrator"],
  ["Witch", "Blood Mage", "Infernalist", "Lich"],
  ["Sorceress", "Chronomancer", "Disciple of Varashta", "Stormweaver"],
  ["Druid", "Oracle", "Shaman"],
].map(([className, ...ascendancies]) => ({ className, ascendancies }));

let cached: Promise<ClassChoice[]> | undefined;
export function loadClassChoices(): Promise<ClassChoice[]> {
  cached ??= loadAscendancies()
    .then((d) => groupByClass(d.ascendancies).map((g) => ({ className: g.className, ascendancies: g.trees.map((t) => t.name) })))
    .catch(() => FALLBACK_CLASSES);
  return cached;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * What the card holds, matched to the list: the chat may write "witch" or only an ascendancy.
 * `class` is the list's spelling (or the text as written when it isn't a class we know).
 */
export function matchClass(list: ClassChoice[], cls?: string, ascendancy?: string): { class?: string; ascendancy?: string; known: boolean } {
  const byAsc = ascendancy ? list.find((c) => c.ascendancies.some((a) => same(a, ascendancy))) : undefined;
  const byClass = cls ? list.find((c) => same(c.className, cls)) : undefined;
  const choice = byClass ?? byAsc;
  if (!choice) return { class: cls || undefined, ascendancy: ascendancy || undefined, known: !cls && !ascendancy };
  const asc = ascendancy ? choice.ascendancies.find((a) => same(a, ascendancy)) : undefined;
  return { class: choice.className, ascendancy: asc ?? (ascendancy || undefined), known: true };
}
