// Builds the game data the app ships in public/data/ from RePoE's PoE2 export
// (https://repoe-fork.github.io/poe2/, an open export of the game files for tool makers).
// Rerun on patch day and commit the result:
//
//   node tools/data/build-data.mjs
//
// Output (all trimmed to what the app shows):
//   items.json      base types (class, size, art, requirements, properties, implicit text),
//                   unique names (class, art), item class names
//   gems.json       every released skill, spirit and support gem: colour, tags, icon, short text
//   gem-ids.json    the game's gem ids (last part of the metadata path) -> gem name, for maxroll planners
//   gems/<id>.json  one gem's tooltip: description, cast time, and stat lines for every level
//   augments.json   runes, soul cores and other socketables, with their effect per item category
//   keywords.json   the game's glossary, for the [Keyword|text] markup in descriptions
//   mod-tiers.json  prefixes and suffixes with their ranges, to show tiers on plain Ctrl+C pastes (mods.mjs)
//
// Art is not copied: the Worker fetches it from RePoE on demand and caches it (/api/art/).
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildModTiers } from "./mods.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "public", "data");
const SOURCE = "https://repoe-fork.github.io/poe2";
const HEADERS = { "User-Agent": "Exile Companion data build (https://poe2.ritzcar.dev)" };

async function get(file) {
  const res = await fetch(`${SOURCE}/${file}.min.json`, { headers: HEADERS });
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return res.json();
}

// Item classes the app never shows: hidden, removed, PoE1-only or cosmetic.
const SKIP_CLASS =
  /_OLD$|^(HiddenItem|Microtransaction|GiftBox|FishingRod|QuestItem|InstanceLocalItem|ArchnemesisMod|MemoryLine|ConventionTreasure|PantheonSoul|IncursionItem|IncursionArm|IncursionLeg|Incubator|IncubatorStackable|BrequelFruit|SentinelDrone|Heist.*|ItemisedSanctum|SanctumSpecialRelic|DelveSocketableCurrency|DelveStackableSocketableCurrency|UltimatumKey|DivinationCard|TowerAugmentation|Active Skill Gem|Support Skill Gem|Meta Skill Gem)$/;

const artPath = (dds) => (dds ? dds.replace(/\.dds$/i, ".webp") : undefined);
const plain = (markup) => markup.replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1");
const slug = (name) =>
  name
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const drop = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== 0 && !(Array.isArray(v) && !v.length)));
const lines = (statText) => Object.values(statText ?? {}).flatMap((text) => String(text).split("\n"));

console.log("Fetching RePoE PoE2 export…");
const [baseItems, mods, uniques, itemClasses, gems, skills, gemTags, augments, keywords] = await Promise.all(
  ["base_items", "mods", "uniques", "item_classes", "skill_gems", "skills", "gem_tags", "augments", "keywords"].map(get),
);

// ---- Items ----
const classes = {};
for (const [id, c] of Object.entries(itemClasses)) if (c.name && !SKIP_CLASS.test(id)) classes[id] = c.name;

const bases = {};
for (const base of Object.values(baseItems)) {
  if (base.release_state !== "released" || !base.name || SKIP_CLASS.test(base.item_class) || bases[base.name]) continue;
  if (!classes[base.item_class]) continue;
  const req = base.requirements ?? {};
  const props = { ...base.properties };
  const description = props.description;
  delete props.description;
  delete props.directions;
  delete props.full_stack_turns_into;
  delete props.stack_size_currency_tab;
  bases[base.name] = drop({
    c: base.item_class,
    w: base.inventory_width,
    h: base.inventory_height,
    art: artPath(base.visual_identity?.dds_file),
    lvl: req.level,
    str: req.strength,
    dex: req.dexterity,
    int: req.intelligence,
    props: Object.keys(props).length ? props : undefined,
    implicits: (base.implicits ?? []).map((id) => mods[id]?.text).filter(Boolean),
    desc: description,
  });
}

const uniqueItems = {};
for (const u of Object.values(uniques)) {
  if (u.is_alternate_art || uniqueItems[u.name]) continue;
  uniqueItems[u.name] = drop({ c: u.item_class, w: u.inventory_width, h: u.inventory_height, art: artPath(u.visual_identity?.dds_file) });
}

// ---- Gems ----
const tagName = Object.fromEntries(Object.entries(gemTags).filter(([, v]) => v).map(([k, v]) => [k, plain(v)]));
const gemIndex = {};
const gemFiles = {};
for (const gem of Object.values(gems)) {
  const name = gem.base_item?.display_name;
  if (!name || gem.base_item.release_state !== "released" || gemIndex[name]) continue;
  let id = slug(name);
  while (gemFiles[id]) id += "-x";
  const skill = skills[gem.grants_skills?.[0]];
  const active = skill?.active_skill;
  gemIndex[name] = drop({
    id,
    color: gem.color,
    type: gem.gem_type,
    tags: (gem.tags ?? []).map((t) => tagName[t]).filter(Boolean),
    icon: artPath(gem.icon_dds_file),
    text: gem.support_text ?? active?.description,
  });

  const levelInfo = {};
  for (const [lvl, data] of Object.entries(skill?.per_level ?? {})) {
    const info = drop({ cost: data.costs, cooldown: data.cooldown, reservation: data.reservations, uses: data.stored_uses });
    if (Object.keys(info).length) levelInfo[lvl] = info;
  }
  const sets = (skill?.stat_sets ?? []).map((set, i) => {
    const perLevel = {};
    for (const [lvl, data] of Object.entries(set.per_level ?? {})) {
      const l = lines(data.stat_text);
      if (l.length) perLevel[lvl] = l;
    }
    return drop({
      label: i > 0 && Array.isArray(set.label) ? set.label[0] : undefined,
      static: lines(set.static?.stat_text),
      quality: (set.static?.quality_stats ?? []).map((q) => q.stat),
      levels: Object.keys(perLevel).length ? perLevel : undefined,
    });
  });
  gemFiles[id] = drop({
    name,
    description: active?.description,
    support: gem.support_text,
    types: active?.types,
    castTime: skill?.cast_time,
    costMultiplier: skill?.static?.cost_multiplier,
    reservation: skill?.static?.reservations,
    levels: Object.keys(levelInfo).length ? levelInfo : undefined,
    sets: sets.filter((s) => Object.keys(s).length),
  });
}

// ---- Augments (runes, soul cores, talismans…) ----
const augmentOut = {};
for (const [id, aug] of Object.entries(augments)) {
  const name = baseItems[id]?.name;
  if (!name) continue;
  const effects = {};
  for (const [category, data] of Object.entries(aug.categories ?? {})) {
    effects[category] = (data.stat_text ?? []).flatMap((t) => t.split("\n"));
  }
  augmentOut[name] = drop({ type: aug.type_name ? plain(aug.type_name) : undefined, lvl: aug.required_level, limit: aug.limit ? plain(aug.limit) : undefined, effects });
}

// ---- Keywords ----
const keywordOut = {};
for (const [id, k] of Object.entries(keywords)) {
  if (k.term && k.definition) keywordOut[id] = { term: k.term, def: k.definition.replace(/\r\n/g, "\n").trim() };
}

// ---- Write ----
const meta = { source: SOURCE, built: new Date().toISOString().slice(0, 10) };
// Only what this script writes: public/data/wiki/ is the wiki snapshot (build-wiki.mjs).
rmSync(join(OUT, "gems"), { recursive: true, force: true });
mkdirSync(join(OUT, "gems"), { recursive: true });
const write = (file, data) => writeFileSync(join(OUT, file), JSON.stringify(data));
write("items.json", { ...meta, classes, bases, uniques: uniqueItems });
write("gems.json", { ...meta, gems: gemIndex });
const UTILITY_TAGS = new Set(["Buff", "Persistent", "Aura", "Herald", "Warcry", "Mark", "Banner", "Meta"]);
// Maxroll planners name gems by metadata path ("Metadata/Items/Gems/SkillGemBoneshatter"); RePoE keys
// some under "Gem/" and some under "Gems/", so key by the last part only.
const gemIds = {};
for (const [key, gem] of Object.entries(gems)) {
  const name = gem.base_item?.display_name;
  if (!name || !gemIndex[name]) continue;
  for (const path of [key, gem.base_item.id]) if (path) gemIds[path.split("/").pop()] = name;
}
// Buffs, auras, heralds and warcries: never a build's main skill.
const utility = Object.keys(gemIndex).filter((n) => gemIndex[n].type !== "support" && gemIndex[n].tags?.some((t) => UTILITY_TAGS.has(t)));
write("gem-ids.json", { ...meta, ids: gemIds, utility });
for (const [id, data] of Object.entries(gemFiles)) write(`gems/${id}.json`, data);
write("augments.json", { ...meta, augments: augmentOut });
write("keywords.json", { ...meta, keywords: keywordOut });
const modTiers = buildModTiers(mods, baseItems, SKIP_CLASS);
write("mod-tiers.json", { ...meta, ...modTiers });

console.log(
  `items: ${Object.keys(bases).length} bases, ${Object.keys(uniqueItems).length} uniques · gems: ${Object.keys(gemIndex).length} · augments: ${Object.keys(augmentOut).length} · keywords: ${Object.keys(keywordOut).length} · mod tiers: ${modTiers.mods.length}`,
);
