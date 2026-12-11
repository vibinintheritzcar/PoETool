// Jewels in the tree's sockets: a pasted Ctrl+C jewel, or one imported from a PoB build.
import { parsePobItem } from "../build/pobItem.ts";
import { parseItemText, type ParsedItem } from "../items/parse.ts";
import type { Jewel } from "./store.ts";

/** The jewel as an item, or undefined if its text can't be read. */
export function parseJewel(j: Jewel | undefined): ParsedItem | undefined {
  if (!j) return undefined;
  try {
    return j.pob ? parsePobItem(j.text) : parseItemText(j.text);
  } catch {
    return undefined;
  }
}

/** Whether a parsed item is a jewel (sockets take nothing else). Magic jewels name their base inside the name. */
export function isJewel(item: ParsedItem): boolean {
  if (item.itemClass) return /jewel/i.test(item.itemClass);
  return /\b(jewel|ruby|emerald|sapphire|diamond)\b/i.test(`${item.baseType ?? ""} ${item.name}`);
}

/** The jewel's modifier lines, for stat totals. */
export function jewelLines(item: ParsedItem | undefined): string[] {
  return item ? item.mods.map((m) => m.text).filter(Boolean) : [];
}
