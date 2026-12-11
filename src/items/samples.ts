// Item text in the format PoE2 copies with Ctrl+C / Ctrl+Alt+C, used by the tests and the
// tooltip gallery (#/gallery). Written from the known format, not copied from the game: replace or
// extend them with real pastes from guildmates whenever an item reads wrong.

export const RARE_RING = `Item Class: Rings
Rarity: Rare
Doom Loop
Lazuli Ring
--------
Requires: Level 20
--------
Item Level: 50
--------
+24 to maximum Mana (implicit)
--------
+40 to maximum Life
+30% to Lightning Resistance
12% increased Rarity of Items found
--------
Corrupted
--------
Note: ~price 3 exalted`;

export const MAGIC_WAND_ADVANCED = `Item Class: Wands
Rarity: Magic
Glowing Withered Wand of the Spark
--------
Requires: Level 11, 21 Int
--------
Item Level: 14
--------
Grants Skill: Level 3 Chaos Bolt
--------
{ Prefix Modifier "Glowing" (Tier: 4) — Damage, Elemental, Lightning, Caster }
Adds 1(1-2) to 9(8-10) Lightning Damage to Spells
{ Suffix Modifier "of the Spark" (Tier: 2) — Elemental, Lightning, Resistance }
+15(11-15)% to Lightning Resistance`;

export const ARMOUR_OLD_REQS = `Item Class: Body Armours
Rarity: Normal
Rusted Cuirass
--------
Quality: +12% (augmented)
Armour: 63 (augmented)
--------
Requirements:
Level: 1
Str: 8
--------
Sockets: S S
--------
Item Level: 3
--------
+10 to Strength (rune)`;

export const UNIQUE_BOOTS = `Item Class: Boots
Rarity: Unique
Wanderlust
Rawhide Boots
--------
Evasion Rating: 31
--------
Requires: Level 5
--------
Item Level: 12
--------
+5 to Dexterity
+20 to maximum Mana
Immune to Freeze
15% increased Movement Speed
--------
All the world is my home
And every road leads back to it.`;

export const UNIQUE_ADVANCED = `Item Class: Boots
Rarity: Unique
Wanderlust
Rawhide Boots
--------
Evasion Rating: 31
--------
Item Level: 12
--------
{ Unique Modifier — Attribute }
+5(5-10) to Dexterity
{ Unique Modifier — Speed }
15% increased Movement Speed
--------
All the world is my home.`;

export const GEM = `Item Class: Skill Gems
Rarity: Gem
Fireball
--------
Spell, Projectile, AoE, Fire
Level: 5
Cost: 18 Mana
Cast Time: 1.20 sec
Critical Hit Chance: 9.00%
--------
Requires: Level 9
--------
Launch a large ball of Fire which explodes on impact.
--------
Deals 24 to 36 Fire Damage
Explosion radius is 1.7 metres
--------
Place into an allocated Skill Gem slot in your Skills panel to gain this skill.`;

export const CURRENCY = `Item Class: Stackable Currency
Rarity: Currency
Exalted Orb
--------
Stack Size: 3/20
--------
Augments a Rare item with a new random modifier
--------
Right click this item then left click a rare item to apply it. Rare items can have up to six random modifiers.`;

export const UNIDENTIFIED = `Item Class: Gloves
Rarity: Rare
Stocky Mitts
--------
Armour: 22
--------
Item Level: 30
--------
Unidentified`;

// Real pastes with Ctrl+Alt+C, from Exiled Exchange 2's parser tests (github.com/Kvan7/Exiled-Exchange-2,
// MIT). The game's own tiers in them check the tiers worked out for plain Ctrl+C (tests/modTiers.test.ts).
export const RARE_BELT_ADVANCED = `Item Class: Belts
Rarity: Rare
Corpse Snare
Ornate Belt
--------
Requires: Level 59
--------
Item Level: 80
--------
{ Implicit Modifier }
14(15-10)% reduced Charm Charges used
{ Implicit Modifier — Charm }
Has 2(1-3) Charm Slots
--------
{ Prefix Modifier "Transformative" (Tier: 4) }
11(10-15)% increased Charm Effect Duration
{ Prefix Modifier "Fecund" (Tier: 1) — Life }
+161(150-174) to maximum Life
{ Suffix Modifier "of the Volcano" (Tier: 3) — Elemental, Fire, Resistance }
+32(31-35)% to Fire Resistance
{ Suffix Modifier "of the Titan" (Tier: 2) — Attribute }
+33(31-33) to Strength
{ Suffix Modifier "of Steel Skin" (Tier: 6) }
+94(73-97) to Stun Threshold`;

export const RARE_RING_ADVANCED = `Item Class: Rings
Rarity: Rare
Rune Loop
Prismatic Ring
--------
Requires: Level 45
--------
Item Level: 79
--------
{ Implicit Modifier — Elemental, Fire, Cold, Lightning, Resistance }
+8(7-10)% to all Elemental Resistances
--------
{ Prefix Modifier "Vaporous" (Tier: 3) — Defences }
+143(124-151) to Evasion Rating
{ Suffix Modifier "of the Wrestler" (Tier: 7) — Attribute }
+12(9-12) to Strength
{ Suffix Modifier "of Warmth" (Tier: 3) — Mana }
8(8-12)% increased Mana Regeneration Rate
5% increased Light Radius
{ Suffix Modifier "of the Penguin" (Tier: 7) — Elemental, Cold, Resistance }
+15(11-15)% to Cold Resistance`;

/** The belt above as plain Ctrl+C copies it: no mod headers, no ranges. */
export const RARE_BELT = `Item Class: Belts
Rarity: Rare
Corpse Snare
Ornate Belt
--------
Requires: Level 59
--------
Item Level: 80
--------
14% reduced Charm Charges used (implicit)
Has 2 Charm Slots (implicit)
--------
11% increased Charm Effect Duration
+161 to maximum Life
+32% to Fire Resistance
+33 to Strength
+94 to Stun Threshold`;
