// The example scenario: a level 68 Infernalist and the guide build they're aiming for.
// Synthetic data, labelled as an example wherever it shows. The passive allocation is real
// (golden corpus build 01) and the passive step's target is a real notable 3 points away.
import type { BuildDiff, BuildView, Problem, UpgradeStep } from "./types.ts";

export const EXAMPLE_CHARACTER: BuildView = {
  id: "example-character",
  source: "example",
  name: "Emberwake",
  level: 68,
  className: "Witch",
  ascendancy: "Infernalist",
  mainSkill: "Fireball",
  origin: "Example character",
  stats: {
    dps: 48200,
    life: 2140,
    es: 980,
    mana: 1120,
    toughness: 9800,
    fire: 52,
    cold: 31,
    lightning: 75,
    chaos: -12,
  },
  spirit: { used: 100, total: 100 },
  allocated: [
    2254, 3242, 3823, 4203, 4748, 5501, 9485, 9642, 14666, 17706, 17973, 22290, 22314, 22821, 29502, 32404, 36302, 42076,
    42736, 44871, 45522, 46972, 47307, 51184, 54447, 56216, 59636, 60685, 64046,
  ],
  breakdowns: {
    cold: [
      { label: "Helmet (Dusk Crown)", value: "+26%" },
      { label: "Boots (Ash Track)", value: "+29%" },
      { label: "Ring (Frost Band)", value: "+20%" },
      { label: "Passive tree", value: "+16%" },
      { label: "Endgame penalty", value: "−60%", negative: true },
      { label: "Your cold resistance", value: "31%", total: true },
    ],
    fire: [
      { label: "Focus (Ember Ward)", value: "+31%" },
      { label: "Amulet (Cinder Locket)", value: "+19%" },
      { label: "Gloves (Kindle Grip)", value: "+18%" },
      { label: "Ring (Frost Band)", value: "+16%" },
      { label: "Passive tree", value: "+28%" },
      { label: "Endgame penalty", value: "−60%", negative: true },
      { label: "Your fire resistance", value: "52%", total: true },
    ],
    toughness: [
      { label: "Life", value: "2,140" },
      { label: "Energy shield", value: "980" },
      { label: "Raw health", value: "3,120", total: true },
      { label: "Stretched by resistances and defences", value: "×3.1" },
      { label: "Your toughness", value: "9,800", total: true },
    ],
    dps: [
      { label: "Fireball's average hit", value: "9,850" },
      { label: "Casts per second", value: "4.9" },
      { label: "Your damage per second", value: "48,200", total: true },
    ],
  },
  gear: [
    { slot: "Weapon", name: "Gloom Song", base: "Volatile Wand", rarity: "rare", mods: ["+2 to Level of all Fire Spell Skills", "72% increased Spell Damage", "18% increased Cast Speed"] },
    { slot: "Off hand", name: "Ember Ward", base: "Crystal Focus", rarity: "rare", mods: ["+48 to maximum Energy Shield", "+31% to Fire Resistance", "+52 to maximum Mana"] },
    { slot: "Helmet", name: "Dusk Crown", base: "Beaded Circlet", rarity: "rare", mods: ["+62 to maximum Energy Shield", "+71 to maximum Life", "+26% to Cold Resistance"] },
    { slot: "Body armour", name: "Healthy Silk Robe of Grounding", base: "Silk Robe", rarity: "magic", mods: ["+54 to maximum Life", "+22% to Lightning Resistance"] },
    { slot: "Gloves", name: "Kindle Grip", base: "Stitched Gloves", rarity: "rare", mods: ["+38 to maximum Energy Shield", "+18% to Fire Resistance", "+29% to Lightning Resistance"] },
    { slot: "Boots", name: "Ash Track", base: "Lattice Sandals", rarity: "rare", mods: ["25% increased Movement Speed", "+29% to Cold Resistance", "+44 to maximum Life"] },
    { slot: "Amulet", name: "Cinder Locket", base: "Lapis Amulet", rarity: "rare", mods: ["+21 to Intelligence", "+32 to maximum Mana", "+19% to Fire Resistance"] },
    { slot: "Left ring", name: "Rust Coil", base: "Iron Ring", rarity: "rare", mods: ["Adds 3 to 9 Physical Damage to Attacks", "+12 to Strength", "+38 to Accuracy Rating"] },
    { slot: "Right ring", name: "Frost Band", base: "Sapphire Ring", rarity: "rare", mods: ["+20% to Cold Resistance", "+40 to maximum Mana", "+16% to Fire Resistance"] },
  ],
  skills: [
    { skill: "Fireball", main: true, supports: ["Searing Flame I", "Controlled Destruction", "Arcane Surge"] },
    { skill: "Flame Wall", supports: ["Burning Inscription", "Fan the Flames"] },
    { skill: "Elemental Weakness", supports: [], note: "Curse" },
    { skill: "Archmage", supports: [], note: "Uses spirit" },
  ],
};

export const EXAMPLE_TARGET: BuildView = {
  id: "example-target",
  source: "example",
  name: "Infernalist Fireball",
  level: 90,
  className: "Witch",
  ascendancy: "Infernalist",
  mainSkill: "Fireball",
  origin: "Example guide build",
  stats: {
    dps: 212000,
    life: 3450,
    es: 1620,
    mana: 1480,
    toughness: 24500,
    fire: 75,
    cold: 75,
    lightning: 75,
    chaos: 18,
  },
  spirit: { used: 130, total: 130 },
};

export const EXAMPLE_STEPS: UpgradeStep[] = [
  {
    id: "ring",
    kind: "gear",
    title: "Replace your Iron Ring",
    why: "It only helps attacks, which Fireball doesn't use, and your cold resistance is 44% below the cap. A ring with cold resistance and life fixes most of that.",
    parts: [{ qty: 1, name: "Ring", lines: ["+35% to Cold Resistance", "+60 to maximum Life"], tone: "magic", icon: "ring" }],
    effects: { cold: 35, life: 60, toughness: 3720 },
    headline: "Toughness +38%",
    touches: "Left ring",
  },
  {
    id: "support",
    kind: "gem",
    title: "Swap Searing Flame I for Fire Penetration I on Fireball",
    why: "Same socket, and support gems are cheap. Enemies resist less of your fire damage, so every Fireball hits harder.",
    parts: [{ qty: 1, name: "Fire Penetration I", lines: ["Support gem, goes in Fireball's group"], tone: "gem", icon: "gem" }],
    effects: { dps: 10100 },
    headline: "Damage +21%",
    touches: "Searing Flame I",
  },
  {
    id: "passive",
    kind: "passive",
    title: "Spend 3 passive points to reach Flow Like Water",
    why: "It's 3 points from your tree. Faster casting means more Fireballs per second.",
    parts: [
      { qty: 3, name: "Passive points", lines: ["2 small passives on the way"], tone: "passive", icon: "points" },
      { qty: 1, name: "Flow Like Water", lines: ["8% increased Attack and Cast Speed", "+5 to Dexterity and Intelligence"], tone: "passive", icon: "notable" },
    ],
    effects: { dps: 4650 },
    headline: "Damage +8%",
    passiveTarget: 49220,
  },
  {
    id: "body",
    kind: "gear",
    title: "Upgrade your body armour",
    why: "Your robe has life but no energy shield. A robe with both adds a big layer of protection.",
    parts: [{ qty: 1, name: "Body armour (a robe)", lines: ["+80 to maximum Life", "+140 to maximum Energy Shield"], tone: "magic", icon: "body" }],
    effects: { life: 80, es: 140, toughness: 2300 },
    headline: "Toughness +17%",
    touches: "Body armour",
  },
  {
    id: "amulet",
    kind: "gear",
    title: "Find an amulet with +1 to all spell skills",
    why: "A higher Fireball level raises its base damage, which everything else multiplies.",
    parts: [{ qty: 1, name: "Amulet", lines: ["+1 to Level of all Spell Skills", "+20% to Fire Resistance"], tone: "magic", icon: "amulet" }],
    effects: { dps: 8600, fire: 1 },
    headline: "Damage +14%",
    touches: "Amulet",
  },
];

export const EXAMPLE_PROBLEMS: Problem[] = [
  {
    id: "cold",
    severity: "high",
    title: "Cold resistance is 44% below the cap",
    detail: "Cold hits deal far more damage than they should. This is the most likely reason you die.",
    fixStep: "ring",
  },
  {
    id: "fire",
    severity: "medium",
    title: "Fire resistance is 23% below the cap",
    detail: "Less urgent than cold, but fire bosses will hurt.",
  },
  {
    id: "chaos",
    severity: "medium",
    title: "Chaos resistance is negative",
    detail: "Poison and chaos damage hit you harder than normal. Fine for now; fix it later in the endgame.",
  },
];

export const EXAMPLE_VERDICT =
  "Emberwake hits hard for level 68, but cold attacks are dangerous: cold resistance is 44% below the cap. Fix that first, then work on damage.";

export const EXAMPLE_DIFF: BuildDiff = {
  gear: {
    summary: "4 of your 9 items are behind the guide's.",
    items: ["Left ring", "Body armour", "Amulet", "Weapon"],
  },
  gems: {
    summary: "Fireball uses 2 different supports in the guide.",
    items: ["Fire Penetration I instead of Searing Flame I", "Magnified Area I instead of Arcane Surge"],
  },
  passives: {
    summary: "The guide has 22 more points (level 90). 19 of your 29 match it.",
    items: ["Flow Like Water", "Infused Flesh", "Eldritch Will"],
  },
};
