// Mod tiers for items pasted with plain Ctrl+C (public/data/mod-tiers.json), from RePoE's PoE2
// `mods` and `base_items`. Kept as small as possible: only the prefixes and suffixes that can roll
// on an item, their stat text with every number turned into "#", the numbers' ranges, the level
// that orders a ladder into tiers, and which bases can roll each one. src/items/modTiers.ts reads it.
//
// Output:
//   bases   base type name -> kind (bases with the same domain and relevant tags share a kind)
//   texts   stat text shapes, lines joined by "\n", numbers as "#": "+# to maximum Life"
//   spawns  lists of kinds; each mod points at the list of kinds it can roll on
//   mods    [ladder, affix (0 prefix, 1 suffix), level, text, spawn, min1, max1, min2, max2…],
//           sorted by ladder, then level from highest to lowest; ladder numbers are only labels

/** Mod domains a pasted item's prefixes and suffixes come from (desecrated: revealed Abyss mods). */
const DOMAINS = new Set(["item", "flask", "misc", "desecrated"]);
const BASE_DOMAINS = new Set(["item", "flask", "misc"]);
const plain = (markup) => markup.replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1");
// "(10-19)" or a bare number; ranges can be negative: "(-10--5)".
const NUMBER = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)|(-?\d+(?:\.\d+)?)/g;

/** True when a mod's spawn weights let it roll on an item with these tags (first matching tag wins). */
function canRoll(mod, tags) {
  for (const w of mod.spawn_weights ?? []) if (tags.has(w.tag)) return w.weight > 0;
  return false;
}

export function buildModTiers(mods, baseItems, skipClass) {
  const affixes = Object.values(mods).filter(
    (m) =>
      DOMAINS.has(m.domain) &&
      (m.generation_type === "prefix" || m.generation_type === "suffix") &&
      m.text &&
      !m.is_essence_only &&
      (m.spawn_weights ?? []).some((w) => w.weight > 0),
  );
  const vocabulary = new Set(affixes.flatMap((m) => m.spawn_weights.map((w) => w.tag)));
  const fits = (m, domain) => m.domain === domain || m.domain === "desecrated";

  // Kinds: bases that roll the same mods share one.
  const kinds = [];
  const kindIndex = new Map();
  const bases = {};
  for (const b of Object.values(baseItems)) {
    if (b.release_state !== "released" || !b.name || b.name in bases) continue;
    if (!BASE_DOMAINS.has(b.domain) || skipClass.test(b.item_class)) continue;
    const tags = new Set((b.tags ?? []).filter((t) => vocabulary.has(t)));
    if (!affixes.some((m) => fits(m, b.domain) && canRoll(m, tags))) continue;
    const key = `${b.domain}|${[...tags].sort().join(",")}`;
    if (!kindIndex.has(key)) {
      kindIndex.set(key, kinds.length);
      kinds.push({ domain: b.domain, tags });
    }
    bases[b.name] = kindIndex.get(key);
  }

  const texts = [];
  const textIndex = new Map();
  const spawns = [];
  const spawnIndex = new Map();
  const ladders = new Map();
  const rows = [];
  for (const m of affixes) {
    const spawn = kinds.flatMap((k, i) => (fits(m, k.domain) && canRoll(m, k.tags) ? [i] : []));
    if (!spawn.length) continue;
    const ranges = [];
    const shape = plain(m.text).replace(NUMBER, (_, min, max, n) => {
      ranges.push(n !== undefined ? Number(n) : Number(min), n !== undefined ? Number(n) : Number(max));
      return "#";
    });
    if (!textIndex.has(shape)) {
      textIndex.set(shape, texts.length);
      texts.push(shape);
    }
    const spawnKey = spawn.join(",");
    if (!spawnIndex.has(spawnKey)) {
      spawnIndex.set(spawnKey, spawns.length);
      spawns.push(spawn);
    }
    const ladderKey = `${m.domain}:${m.generation_type}:${m.type}`;
    if (!ladders.has(ladderKey)) ladders.set(ladderKey, ladders.size);
    rows.push([ladders.get(ladderKey), m.generation_type === "prefix" ? 0 : 1, m.required_level ?? 0, textIndex.get(shape), spawnIndex.get(spawnKey), ...ranges]);
  }
  rows.sort((a, b) => a[0] - b[0] || b[2] - a[2]);
  return { bases, texts, spawns, mods: rows };
}
