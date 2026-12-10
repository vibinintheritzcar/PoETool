// Path of Building's item text (inside <Item> in an export) as a ParsedItem, so the same tooltip
// shows a guide's gear. PoB's format is close to Ctrl+C text but without the "--------" sections:
//   Rarity: RARE / name / base / "Key: value" lines / Implicits: N / N implicit lines / explicits
// Mod lines can start with {tags} such as {crafted}, {rune}, {range:0.5} or {variant:1,2}.
import type { ModKind, ParsedItem, ParsedMod, ParsedProperty } from "../items/parse.ts";

const PROPS = new Set(["Quality", "Evasion", "Armour", "Energy Shield", "Spirit"]);
const RARITY: Record<string, string> = { NORMAL: "Normal", MAGIC: "Magic", RARE: "Rare", UNIQUE: "Unique", RELIC: "Unique", CURRENCY: "Currency", GEM: "Gem" };

export function parsePobItem(raw: string): ParsedItem {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rarity = RARITY[(lines.shift() ?? "").replace(/^Rarity:\s*/i, "").toUpperCase()] ?? "Normal";
  const name = lines.shift() ?? "";
  const baseType = rarity === "Rare" || rarity === "Unique" ? lines.shift() : undefined;
  const item: ParsedItem = {
    rarity,
    name,
    baseType,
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
  let selectedVariant: string | undefined;
  let implicitsLeft = -1;
  const props: ParsedProperty[] = [];
  for (const line of lines) {
    const meta = /^([A-Za-z][A-Za-z ]*?):\s*(.*)$/.exec(line);
    if (implicitsLeft < 0 && meta && !line.startsWith("{")) {
      const [, key, value] = meta;
      if (key === "Implicits") implicitsLeft = Number(value) || 0;
      else if (key === "Item Level") item.itemLevel = Number(value) || undefined;
      else if (key === "LevelReq") item.requirements.level = Number(value) || undefined;
      else if (key === "Selected Variant") selectedVariant = value;
      else if (PROPS.has(key)) props.push({ label: key, value });
      continue;
    }
    if (implicitsLeft < 0) implicitsLeft = 0;
    if (line === "Corrupted") {
      item.corrupted = true;
      continue;
    }
    if (line === "Mirrored") {
      item.mirrored = true;
      continue;
    }
    let text = line;
    const tags: string[] = [];
    for (let m = /^\{([^}]*)\}/.exec(text); m; m = /^\{([^}]*)\}/.exec(text)) {
      tags.push(m[1]);
      text = text.slice(m[0].length);
    }
    const variant = tags.find((t) => t.startsWith("variant:"));
    if (variant && selectedVariant && !variant.slice(8).split(",").includes(selectedVariant)) continue;
    if (tags.includes("disabled") || !text) continue;
    let kind: ModKind = implicitsLeft > 0 ? "implicit" : "explicit";
    if (tags.includes("rune")) kind = "rune";
    else if (tags.includes("enchant")) kind = "enchant";
    else if (tags.includes("crafted")) kind = "crafted";
    else if (tags.includes("fractured")) kind = "fractured";
    else if (tags.includes("desecrated")) kind = "desecrated";
    const mod: ParsedMod = { text, kind };
    if (tags.includes("prefix")) mod.affix = "prefix";
    if (tags.includes("suffix")) mod.affix = "suffix";
    item.mods.push(mod);
    if (implicitsLeft > 0) implicitsLeft--;
  }
  item.properties = props.filter((p) => p.value && p.value !== "0");
  return item;
}
