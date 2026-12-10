// Reads the text PoE2 copies when you hover an item and press Ctrl+C (or Ctrl+Alt+C for the
// "advanced" version with mod names and tiers). Sections are separated by a line of 8 dashes.
// Pure function, no game data needed: tooltips and the AI both build on its result.

export type ModKind = "implicit" | "explicit" | "rune" | "enchant" | "crafted" | "fractured" | "desecrated" | "granted";

export interface ParsedMod {
  text: string;
  kind: ModKind;
  /** From Ctrl+Alt+C only. */
  affix?: "prefix" | "suffix";
  name?: string;
  tier?: number;
  tags?: string[];
}

export interface ParsedProperty {
  label: string;
  value: string;
  augmented?: boolean;
}

export interface Requirements {
  level?: number;
  str?: number;
  dex?: number;
  int?: number;
}

export interface ParsedItem {
  itemClass?: string;
  rarity: string;
  name: string;
  /** Rare and unique items have a separate base type line. */
  baseType?: string;
  /** Gems: the tag line, e.g. ["Spell", "Projectile", "Fire"]. */
  tags: string[];
  properties: ParsedProperty[];
  requirements: Requirements;
  itemLevel?: number;
  sockets?: string;
  mods: ParsedMod[];
  /** Gem and currency descriptions, usage hints. */
  description: string[];
  flavour: string[];
  corrupted: boolean;
  unidentified: boolean;
  mirrored: boolean;
  sanctified: boolean;
  note?: string;
}

export class ItemParseError extends Error {}

const SEPARATOR = /^-{8,}$/;
const MOD_SUFFIX = /\s*\((implicit|rune|enchant|crafted|fractured|desecrated)\)$/;
const ADVANCED = /^\{\s*(.+?)\s*\}$/;
const HINT = /^(Right click|Right-click|Shift click|Place (into|in)|Can be used|Travel to|Use this|Click to)/i;
const FLAGS: Record<string, keyof Pick<ParsedItem, "corrupted" | "unidentified" | "mirrored" | "sanctified">> = {
  Corrupted: "corrupted",
  Unidentified: "unidentified",
  Mirrored: "mirrored",
  Sanctified: "sanctified",
};

const toInt = (s: string | undefined) => (s === undefined ? undefined : Number.parseInt(s.replace(/[+,]/g, ""), 10));
const clean = (s: string) => s.replace(/\s*\((augmented|unmet)\)/g, "").trim();

function parseRequirements(lines: string[], into: Requirements): boolean {
  const first = lines[0];
  // "Requires: Level 20, 30 Str, 45 (augmented) Int"
  const inline = first.match(/^Requires:?\s*(.+)$/);
  if (inline && lines.length === 1) {
    for (const part of clean(inline[1]).split(/,\s*/)) {
      const level = part.match(/^Level\s+(\d+)/i);
      const attr = part.match(/^(\d+)\s+(Str|Dex|Int)/i) ?? part.match(/^(Str|Dex|Int):?\s*(\d+)/i);
      if (level) into.level = toInt(level[1]);
      else if (attr) {
        const [num, key] = /^\d/.test(attr[1]) ? [attr[1], attr[2]] : [attr[2], attr[1]];
        into[key.toLowerCase() as "str" | "dex" | "int"] = toInt(num);
      }
    }
    return true;
  }
  // "Requirements:" then "Level: 20", "Str: 30"…
  if (/^Requirements:?$/.test(first)) {
    for (const line of lines.slice(1)) {
      const m = clean(line).match(/^(Level|Str|Dex|Int)\w*:\s*(\d+)/i);
      if (!m) continue;
      const key = m[1].toLowerCase();
      if (key === "level") into.level = toInt(m[2]);
      else into[key as "str" | "dex" | "int"] = toInt(m[2]);
    }
    return true;
  }
  return false;
}

function parseAdvanced(header: string): Pick<ParsedMod, "affix" | "name" | "tier" | "tags" | "kind"> {
  // e.g. Prefix Modifier "Hale" (Tier: 9) — Life, Defences
  const [head, tagText] = header.split(/\s+[—–-]\s+/, 2);
  const out: Pick<ParsedMod, "affix" | "name" | "tier" | "tags" | "kind"> = { kind: "explicit" };
  if (/^Prefix/i.test(head)) out.affix = "prefix";
  if (/^Suffix/i.test(head)) out.affix = "suffix";
  if (/^Implicit/i.test(head)) out.kind = "implicit";
  if (/^Crafted/i.test(head)) out.kind = "crafted";
  if (/^Desecrated/i.test(head)) out.kind = "desecrated";
  const name = head.match(/"([^"]+)"/);
  if (name) out.name = name[1];
  const tier = head.match(/(?:Tier|Rank):\s*(\d+)/i);
  if (tier) out.tier = toInt(tier[1]);
  if (tagText) out.tags = tagText.split(/,\s*/).filter(Boolean);
  return out;
}

export function parseItemText(raw: string): ParsedItem {
  const text = raw.replace(/\r\n?/g, "\n").trim();
  const sections = text
    .split("\n")
    .reduce<string[][]>(
      (acc, line) => {
        if (SEPARATOR.test(line.trim())) acc.push([]);
        else if (line.trim()) acc[acc.length - 1].push(line.trim());
        return acc;
      },
      [[]],
    )
    .filter((s) => s.length);

  const header = sections.shift() ?? [];
  const item: ParsedItem = {
    rarity: "",
    name: "",
    tags: [],
    properties: [],
    requirements: {},
    mods: [],
    description: [],
    flavour: [],
    corrupted: false,
    unidentified: false,
    mirrored: false,
    sanctified: false,
  };
  const names: string[] = [];
  for (const line of header) {
    const cls = line.match(/^Item Class:\s*(.+)$/);
    const rarity = line.match(/^Rarity:\s*(.+)$/);
    if (cls) item.itemClass = cls[1];
    else if (rarity) item.rarity = rarity[1];
    else names.push(line);
  }
  if (!item.rarity || !names.length) {
    throw new ItemParseError("That doesn't look like an item. In game, hover the item and press Ctrl+C, then paste.");
  }
  item.name = names[0];
  if (names[1]) item.baseType = names[1];

  const isGem = item.rarity === "Gem";
  const isCurrency = item.rarity === "Currency";
  const textSections: string[][] = [];
  const hints: string[] = [];

  sections.forEach((lines, index) => {
    if (lines.length === 1 && FLAGS[lines[0]]) {
      item[FLAGS[lines[0]]] = true;
      return;
    }
    const note = lines[0].match(/^Note:\s*(.+)$/);
    if (note && lines.length === 1) {
      item.note = note[1];
      return;
    }
    if (parseRequirements(lines, item.requirements)) return;
    if (lines.length === 1 && /^Item Level:/.test(lines[0])) {
      item.itemLevel = toInt(lines[0].split(":")[1].trim());
      return;
    }
    if (HINT.test(lines[0])) {
      hints.push(...lines);
      return;
    }
    // Gems start their first section with the tag line: "Spell, Projectile, AoE, Fire".
    if (isGem && index === 0 && !lines[0].includes(":")) {
      item.tags = lines[0].split(/,\s*/);
      lines = lines.slice(1);
      if (!lines.length) return;
    }

    const hasMarkedMod = lines.some((l) => MOD_SUFFIX.test(l) || ADVANCED.test(l));
    const allProperties = !hasMarkedMod && lines.every((l) => /^[^:]{1,40}:\s+\S/.test(l));
    if (allProperties) {
      for (const line of lines) {
        const [label, ...rest] = line.split(":");
        const value = rest.join(":").trim();
        if (label === "Sockets") item.sockets = value;
        else if (label === "Grants Skill") item.mods.push({ text: line, kind: "granted" });
        else if (label === "Item Level") item.itemLevel = toInt(value);
        else item.properties.push({ label, value: clean(value), ...(/\(augmented\)/.test(value) ? { augmented: true } : {}) });
      }
      return;
    }

    if (hasMarkedMod) {
      let pending: ReturnType<typeof parseAdvanced> | undefined;
      for (const line of lines) {
        const adv = line.match(ADVANCED);
        if (adv) {
          pending = parseAdvanced(adv[1]);
          continue;
        }
        const suffix = line.match(MOD_SUFFIX);
        const kind = (suffix?.[1] as ModKind | undefined) ?? pending?.kind ?? "explicit";
        item.mods.push({ ...pending, text: line.replace(MOD_SUFFIX, ""), kind });
      }
      return;
    }
    textSections.push(lines);
  });

  // Unmarked text: descriptions for gems and currency; otherwise explicit mods, except that a
  // unique's last text section (after its mods) is flavour text.
  if (isGem || isCurrency) {
    item.description.push(...textSections.flat());
  } else {
    // With Ctrl+Alt+C the mods are already marked, so any leftover text is flavour.
    const markedExplicit = item.mods.some((m) => m.kind === "explicit");
    if (item.rarity === "Unique" && (textSections.length >= 2 || (markedExplicit && textSections.length))) {
      item.flavour = textSections.pop()!;
    }
    for (const lines of textSections) for (const line of lines) item.mods.push({ text: line, kind: "explicit" });
  }
  item.description.push(...hints);
  return item;
}
