// Jewels in the tree's sockets: a pasted Ctrl+C jewel, or one imported from a PoB build. Most
// jewels just add their own mods. Radius jewels (Time-Lost jewels and some uniques) change the
// passives around their socket instead: "Notable Passive Skills in Radius also grant …",
// "x% increased Effect of Small Passive Skills in Radius", "Increases and Reductions to Cold
// Damage in Radius are transformed to apply to Fire Damage". `treeStatLines` works those out.
import { parsePobItem } from "../build/pobItem.ts";
import { parseItemText, type ParsedItem } from "../items/parse.ts";
import { nodeStats, scaleStat, type Attribute, type PassiveKind, type TreeGraph } from "./graph.ts";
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

// ---- Radius effects ----

export type RadiusSize = "Small" | "Medium" | "Large" | "Very Large";

/**
 * How far each radius reaches, in tree.json's units (GGG's export, the tree's centre at 0,0).
 * GGG's export doesn't carry these: they are Path of Building's PoE2 values (1000, 1150, 1300,
 * 1500) times the game's PassiveTreeJewelDistanceMultiplier (1.2), measured centre to centre.
 */
export const RADIUS_SIZE: Record<RadiusSize, number> = { Small: 1200, Medium: 1380, Large: 1560, "Very Large": 1800 };
const SIZES = Object.keys(RADIUS_SIZE) as RadiusSize[];
const SIZE_WORD = "(Small|Medium|Large|Very Large)";

/** Unique radius jewels whose text may not say their radius (the wiki lists it). */
const UNIQUE_SIZE: Record<string, RadiusSize> = { "Against the Darkness": "Medium" };

type Kinds = ReadonlySet<PassiveKind>;
const SMALL: Kinds = new Set(["s"]);
const NOTABLE: Kinds = new Set(["n"]);
const NON_KEYSTONE: Kinds = new Set(["s", "n", "a"]);
const kindsOf = (word: string): Kinds => (/^notable/i.test(word) ? NOTABLE : SMALL);

/** A rewrite of a passive's stat line ("…Cold Damage" -> "…Fire Damage"), at a share of its value. */
interface Transform {
  test: RegExp;
  to: string;
  factor: number;
  /** Only lines that increase or reduce something ("Increases and Reductions to …"). */
  inc?: boolean;
}

export interface RadiusJewel {
  socket: number;
  name: string;
  size?: RadiusSize;
  radius?: number;
  /** Lines a passive of these kinds in radius gains ("also grant"). */
  grants: { kinds: Kinds; line: string }[];
  /** % increased effect for passives of these kinds in radius (-100: they grant nothing). */
  effects: { kinds: Kinds; pct: number; allocatedOnly?: boolean }[];
  transforms: Transform[];
  /** "Grants all bonuses of Unallocated Small Passive Skills in Radius". */
  unallocatedSmall: boolean;
  /** Lines that count as the jewel's own stats (everything not worked out as a radius effect). */
  own: string[];
  /** Radius lines it couldn't work out: they stay in `own`, verbatim, as before. */
  unknown: string[];
}

const DAMAGE_TYPES = ["Physical", "Fire", "Cold", "Lightning", "Chaos", "Elemental"];

/** "Cold and Lightning Damage", "Life", "other Damage Types" -> what a passive's line says. */
function transformTests(from: string, to: string): RegExp[] | undefined {
  const toType = /^(\w+) Damage$/i.exec(to)?.[1];
  if (/^other Damage Types$/i.test(from)) return DAMAGE_TYPES.filter((t) => t.toLowerCase() !== toType?.toLowerCase()).map((t) => new RegExp(`\\b${t} Damage\\b`, "i"));
  const damage = /^(.+) Damage$/i.exec(from);
  if (damage) {
    const types = damage[1].split(/\s*(?:,|\band\b)\s*/).filter(Boolean);
    if (!types.every((t) => DAMAGE_TYPES.some((d) => d.toLowerCase() === t.toLowerCase()))) return undefined;
    return types.map((t) => new RegExp(`\\b${t} Damage\\b`, "i"));
  }
  if (/^Life$/i.test(from)) return [/\bmaximum Life\b/i];
  if (/^Mana$/i.test(from)) return [/\bmaximum Mana\b/i];
  if (/^Energy Shield$/i.test(from)) return [/\b(?:maximum )?Energy Shield\b(?! Recharge| Recovery| Regen)/i];
  if (/^Armour$/i.test(from)) return [/\bArmour\b/i];
  return undefined;
}

/** What a passive's line becomes: "maximum Energy Shield" for Life, "Fire Damage" for a type. */
function transformTarget(from: string, to: string): string {
  if (/^Energy Shield$/i.test(to) && /^Life$|^Mana$/i.test(from)) return "maximum Energy Shield";
  if (/^Mana$/i.test(to)) return "maximum Mana";
  if (/^Life$/i.test(to)) return "maximum Life";
  return to;
}

/** Ctrl+C can break a long mod over two lines ("Increases and Reductions to" / "Cold and …"). */
function joinBroken(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const prev = out.at(-1);
    if (prev && (/Increases and Reductions to$/i.test(prev) || /^(?:also grant|are transformed)\b/i.test(line))) out[out.length - 1] = `${prev} ${line.trim()}`;
    else out.push(line.trim());
  }
  return out;
}

/** Reads a jewel's radius and what its mods do to the passives in it. */
export function readRadiusJewel(socket: number, item: ParsedItem, text: string): RadiusJewel {
  const j: RadiusJewel = { socket, name: item.name, grants: [], effects: [], transforms: [], unallocatedSmall: false, own: [], unknown: [] };
  const sizeAt = (s: string | undefined) => SIZES.find((x) => x.toLowerCase() === s?.trim().toLowerCase());
  const bigger = (s: RadiusSize | undefined) => {
    if (s && (!j.size || SIZES.indexOf(s) > SIZES.indexOf(j.size))) j.size = s;
  };
  bigger(sizeAt(new RegExp(`^\\s*Radius:\\s*${SIZE_WORD}\\s*$`, "im").exec(text)?.[1]));
  bigger(sizeAt(item.properties.find((p) => /^Radius$/i.test(p.label))?.value));
  const radiusLines: string[] = [];
  for (const line of joinBroken(jewelLines(item))) {
    let m: RegExpExecArray | null;
    if ((m = new RegExp(`^Upgrades Radius to ${SIZE_WORD}$`, "i").exec(line))) bigger(sizeAt(m[1]));
    else if ((m = /^(Small|Notable) Passive Skills in Radius also grant (.+)$/i.exec(line))) j.grants.push({ kinds: kindsOf(m[1]), line: m[2] });
    else if ((m = /^([+-]?\d+(?:\.\d+)?)% (increased|reduced) Effect of (Small|Notable) Passive Skills in Radius$/i.exec(line)))
      j.effects.push({ kinds: kindsOf(m[3]), pct: Number(m[1]) * (m[2].toLowerCase() === "reduced" ? -1 : 1) });
    else if ((m = /^([+-]?\d+(?:\.\d+)?)% (increased|reduced) Effect of non-Keystone Passive Skills in Radius$/i.exec(line)))
      j.effects.push({ kinds: NON_KEYSTONE, pct: Number(m[1]) * (m[2].toLowerCase() === "reduced" ? -1 : 1) });
    else if ((m = /^(Allocated )?(Small|Notable) Passive Skills in Radius grant nothing$/i.exec(line))) j.effects.push({ kinds: kindsOf(m[2]), pct: -100, allocatedOnly: !!m[1] });
    else if (/^Grants all bonuses of Unallocated Small Passive Skills in Radius$/i.test(line)) j.unallocatedSmall = true;
    else if ((m = /^(Strength|Dexterity|Intelligence) from Passives in Radius is Transformed to (Strength|Dexterity|Intelligence)$/i.exec(line)))
      j.transforms.push({ test: new RegExp(`(?<=^[+-]?\\d+(?:\\.\\d+)? to )${m[1]}$`, "i"), to: m[2], factor: 1 });
    else if ((m = /^Increases and Reductions to (.+?) in Radius are Transformed to apply to (.+?)(?: at (\d+)% of their value)?$/i.exec(line))) {
      const tests = transformTests(m[1], m[2]);
      if (!tests) {
        j.own.push(line);
        j.unknown.push(line);
        continue;
      }
      const to = transformTarget(m[1], m[2]);
      for (const test of tests) j.transforms.push({ test, to, factor: m[3] ? Number(m[3]) / 100 : 1, inc: true });
    } else {
      j.own.push(line);
      if (/\bin Radius\b|\bRadius of\b|\bin \w+(?: \w+)? Ring\b/i.test(line)) j.unknown.push(line);
      continue;
    }
    radiusLines.push(line);
  }
  if (!j.size && UNIQUE_SIZE[item.name]) j.size = UNIQUE_SIZE[item.name];
  j.radius = j.size ? RADIUS_SIZE[j.size] : undefined;
  // Without a radius there's nothing to work out: count its lines as before.
  if (!j.radius && (j.grants.length || j.effects.length || j.transforms.length || j.unallocatedSmall)) {
    const upgrades = new RegExp(`^Upgrades Radius to ${SIZE_WORD}$`, "i");
    const left = radiusLines.filter((l) => !upgrades.test(l));
    j.own.push(...left);
    j.unknown.push(...left);
    j.grants = [];
    j.effects = [];
    j.transforms = [];
    j.unallocatedSmall = false;
  }
  return j;
}

/** The jewels in taken sockets, read for their radius. */
export function radiusJewels(g: TreeGraph, jewels: Record<string, Jewel> | undefined, allocated: Iterable<number>): RadiusJewel[] {
  const taken = new Set(allocated);
  const out: RadiusJewel[] = [];
  for (const [key, j] of Object.entries(jewels ?? {})) {
    const socket = Number(key);
    if (!taken.has(socket) || !g.nodes.has(socket)) continue;
    const item = parseJewel(j);
    if (item) out.push(readRadiusJewel(socket, item, j.text));
  }
  return out;
}

/** Whether a node sits inside a jewel's radius (centre to centre, as the game measures). */
export function inRadius(g: TreeGraph, socket: number, id: number, radius: number): boolean {
  const s = g.nodes.get(socket);
  const n = g.nodes.get(id);
  if (!s || !n || id === socket) return false;
  const dx = n.x - s.x;
  const dy = n.y - s.y;
  return dx * dx + dy * dy <= radius * radius;
}

/** Every main-tree node in a socket's radius (not the socket, not class starts). */
export function nodesInRadius(g: TreeGraph, socket: number, radius: number): number[] {
  const out: number[] = [];
  for (const n of g.nodes.values()) if (n.kind !== "c" && inRadius(g, socket, n.id, radius)) out.push(n.id);
  return out;
}

/** Socket -> radius in tree units, for jewels whose radius is known (the canvas's ring). */
export function jewelRadii(g: TreeGraph, jewels: Record<string, Jewel> | undefined, allocated: Iterable<number>): Map<number, number> {
  const out = new Map<number, number>();
  for (const j of radiusJewels(g, jewels, allocated)) if (j.radius) out.set(j.socket, j.radius);
  return out;
}

const hasEffect = (j: RadiusJewel) => j.radius && (j.grants.length || j.effects.length || j.transforms.length || j.unallocatedSmall);

export interface TreeStatOptions {
  attrs?: ReadonlyMap<number, Attribute>;
  jewels?: Record<string, Jewel>;
  /** Every node the loadout has taken: which sockets hold a working jewel. Default: `ids`. */
  allocated?: Iterable<number>;
  /** Add the jewels' own lines (and unallocated small passives they grant). Once per loadout: the main tree. */
  own?: boolean;
}

export interface TreeStats {
  lines: string[];
  /** "Grim Spark: its radius effect isn't counted", one per jewel that has such lines. */
  notes: string[];
}

/**
 * The stat lines of a set of passives, with the radius effects of the loadout's jewels applied:
 * passives in radius transformed, made stronger or weaker, and given their "also grant" lines.
 * With `own`, the jewels' own mods too.
 */
export function treeStatLines(g: TreeGraph, ids: Iterable<number>, opts: TreeStatOptions = {}): TreeStats {
  const list = [...ids];
  const allocated = new Set(opts.allocated ?? list);
  const jewels = radiusJewels(g, opts.jewels, allocated);
  const working = jewels.filter(hasEffect);
  const lines: string[] = [];
  for (const id of list) {
    const n = g.nodes.get(id);
    if (!n) continue;
    let stats = nodeStats(g, id, opts.attrs);
    const near = working.filter((j) => inRadius(g, j.socket, id, j.radius!));
    if (!near.length) {
      lines.push(...stats);
      continue;
    }
    // Transforms first (the first that fits a line wins, so swaps don't undo each other), then effect.
    const rules = near.flatMap((j) => j.transforms);
    if (rules.length)
      stats = stats.map((line) => {
        const rule = rules.find((r) => r.test.test(line) && (!r.inc || /\b(?:increased|reduced)\b/i.test(line)));
        if (!rule) return line;
        const swapped = line.replace(rule.test, rule.to);
        return rule.factor === 1 ? swapped : (scaleStat(swapped, rule.factor) ?? swapped);
      });
    const pct = near.flatMap((j) => j.effects).filter((e) => e.kinds.has(n.kind)).reduce((sum, e) => sum + e.pct, 0);
    if (pct <= -100) stats = [];
    else if (pct) stats = stats.map((line) => scaleStat(line, 1 + pct / 100) ?? line);
    lines.push(...stats);
    for (const j of near) for (const grant of j.grants) if (grant.kinds.has(n.kind)) lines.push(grant.line);
  }
  const notes: string[] = [];
  if (opts.own) {
    for (const j of jewels) {
      lines.push(...j.own);
      if (j.radius && j.unallocatedSmall) for (const id of nodesInRadius(g, j.socket, j.radius)) if (!allocated.has(id) && g.nodes.get(id)!.kind === "s") lines.push(...nodeStats(g, id));
      if (j.unknown.length) notes.push(`${j.name || "A jewel"}: its radius effect isn't counted${j.radius ? "" : " (the radius isn't on its text)"}.`);
    }
  }
  return { lines, notes };
}

/** A sentence for the jewel's tooltip: its radius and the taken passives inside it. */
export function radiusSummary(g: TreeGraph, j: RadiusJewel, allocated: ReadonlySet<number>): string | undefined {
  if (!j.radius || !j.size) return undefined;
  const inside = nodesInRadius(g, j.socket, j.radius);
  const taken = inside.filter((id) => allocated.has(id));
  const count = (k: PassiveKind) => taken.filter((id) => g.nodes.get(id)!.kind === k).length;
  return `${j.size} radius: ${taken.length} of ${inside.length} passives inside are taken (${count("n")} notable, ${count("s")} small${count("a") ? `, ${count("a")} attribute` : ""}).`;
}

