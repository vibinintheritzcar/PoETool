// The whole passive tree as a graph the Tree tab can draw and walk: positions from
// public/data/tree.json (built from Path of Building by tools/data/build-tree.mjs), shortest
// paths for allocating, refunds that never leave nodes cut off, stat totals and search.
import type { Tree } from "../build/compare.ts";

/** [a, b] a straight line, or [a, b, cx, cy] an arc the short way round that centre. */
export type Edge = [number, number] | [number, number, number, number];

export interface TreeData {
  version: string;
  nodes: Tree;
  edges?: Edge[];
  /** Class name -> its start node (two classes share each start). */
  classes?: Record<string, number>;
}

export type PassiveKind = "k" | "n" | "s" | "a" | "j" | "c";

export interface PassiveNode {
  id: number;
  name: string;
  kind: PassiveKind;
  stats: string[];
  /** Neighbours on the main tree. */
  links: number[];
  x: number;
  y: number;
  /** Only this ascendancy can take it (the Oracle's nodes). */
  lock?: string;
}

export interface TreeGraph {
  version: string;
  nodes: Map<number, PassiveNode>;
  edges: Edge[];
  classes: Record<string, number>;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

/** The PoE2 classes, in the game's order. */
export const CLASSES = ["Warrior", "Monk", "Ranger", "Huntress", "Mercenary", "Witch", "Sorceress", "Druid"];

export const KIND_LABEL: Record<PassiveKind, string> = {
  k: "Keystone",
  n: "Notable",
  s: "Passive",
  a: "Attribute",
  j: "Jewel socket",
  c: "Class start",
};

/** The main tree (no ascendancy nodes, no mastery pictures, nothing unconnected). */
export function buildGraph(data: TreeData): TreeGraph {
  const nodes = new Map<number, PassiveNode>();
  for (const [key, n] of Object.entries(data.nodes)) {
    const [name, kind, asc, stats, links, x, y, extra] = n as unknown as [string, string, string, string[], number[], number?, number?, { lock?: string }?];
    if (asc || kind === "m" || kind === "x" || x === undefined || y === undefined) continue;
    if (!links.length && kind !== "c") continue;
    nodes.set(Number(key), { id: Number(key), name, kind: kind as PassiveKind, stats, links, x, y, lock: extra?.lock });
  }
  for (const n of nodes.values()) n.links = n.links.filter((id) => nodes.has(id));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes.values()) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x);
    maxY = Math.max(maxY, n.y);
  }
  const edges = (data.edges ?? []).filter((e) => nodes.has(e[0]) && nodes.has(e[1]));
  return { version: data.version, nodes, edges, classes: data.classes ?? {}, bounds: { minX, minY, maxX, maxY } };
}

/** Where a class starts, if the tree knows it. */
export function classStart(g: TreeGraph, className: string | undefined): number | undefined {
  if (!className) return undefined;
  const hit = Object.keys(g.classes).find((c) => c.toLowerCase() === className.trim().toLowerCase());
  return hit ? g.classes[hit] : undefined;
}

export interface WalkContext {
  /** The class's start node: always allocated, never refunded. */
  start: number;
  /** Unlocks nodes only one ascendancy can take. */
  ascendancy?: string;
}

/** Whether a walk may pass through or end on a node: not another class's start, not locked. */
export function canTake(g: TreeGraph, id: number, ctx: WalkContext): boolean {
  const n = g.nodes.get(id);
  if (!n) return false;
  if (n.kind === "c") return id === ctx.start;
  if (n.lock && n.lock.toLowerCase() !== (ctx.ascendancy ?? "").toLowerCase()) return false;
  return true;
}

/**
 * The nodes to add to reach `target` from what is allocated (and the start), nearest first and
 * ending with the target. Empty if it's already allocated; undefined if it can't be reached.
 */
export function pathTo(g: TreeGraph, allocated: ReadonlySet<number>, ctx: WalkContext, target: number): number[] | undefined {
  if (allocated.has(target) || target === ctx.start) return [];
  if (!canTake(g, target, ctx)) return undefined;
  const parent = new Map<number, number>();
  const queue: number[] = [ctx.start];
  const seen = new Set<number>([ctx.start]);
  // Only allocated nodes that hang off the start count as somewhere to walk from.
  for (const id of connected(g, allocated, ctx.start)) {
    if (!seen.has(id)) {
      seen.add(id);
      queue.push(id);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const next of g.nodes.get(cur)?.links ?? []) {
      if (seen.has(next) || !canTake(g, next, ctx)) continue;
      seen.add(next);
      parent.set(next, cur);
      if (next === target) {
        // Walk back until a node we started from (the start or an allocated node).
        const path: number[] = [];
        for (let at: number | undefined = target; at !== undefined && parent.has(at); at = parent.get(at)) path.unshift(at);
        return path;
      }
      queue.push(next);
    }
  }
  return undefined;
}

/** Allocated nodes joined to the start through other allocated nodes (the start included). */
export function connected(g: TreeGraph, allocated: ReadonlySet<number>, start: number): Set<number> {
  const out = new Set<number>([start]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const next of g.nodes.get(queue[i])?.links ?? []) {
      if (allocated.has(next) && !out.has(next)) {
        out.add(next);
        queue.push(next);
      }
    }
  }
  return out;
}

/** Allocates the shortest path to a node. Unchanged if it can't be reached. */
export function allocate(g: TreeGraph, allocated: ReadonlySet<number>, ctx: WalkContext, target: number): Set<number> {
  const next = new Set(allocated);
  for (const id of pathTo(g, allocated, ctx, target) ?? []) next.add(id);
  return next;
}

/**
 * What refunding a node takes away: the node and every node that only hung on through it.
 * Nodes that weren't joined to the start before (an imported tree from another patch) stay.
 */
export function refundSet(g: TreeGraph, allocated: ReadonlySet<number>, ctx: WalkContext, target: number): number[] {
  if (!allocated.has(target) || target === ctx.start) return [];
  const before = connected(g, allocated, ctx.start);
  const without = new Set(allocated);
  without.delete(target);
  const after = connected(g, without, ctx.start);
  const out = [target];
  for (const id of before) if (id !== target && !after.has(id)) out.push(id);
  return out;
}

export function refund(g: TreeGraph, allocated: ReadonlySet<number>, ctx: WalkContext, target: number): Set<number> {
  const next = new Set(allocated);
  for (const id of refundSet(g, allocated, ctx, target)) next.delete(id);
  return next;
}

/** Points a set of main-tree nodes costs (class starts are free; unknown ids don't count). */
export function pointsUsed(g: TreeGraph, allocated: Iterable<number>): number {
  let n = 0;
  for (const id of allocated) {
    const node = g.nodes.get(id);
    if (node && node.kind !== "c") n++;
  }
  return n;
}

/** Passive points at a level: one a level after the first, plus up to 24 from quests. */
export function totalPoints(level: number | undefined, questPoints = 24): number {
  const lvl = Math.min(Math.max(Math.round(level ?? 1), 1), 100);
  return lvl - 1 + Math.min(Math.max(Math.round(questPoints), 0), 24);
}

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);

/** Nodes whose name or stats contain every word of the search ("ignite", "sword", "life leech"). */
export function searchNodes(g: TreeGraph, query: string): number[] {
  const want = words(query);
  if (!want.length || want.join("").length < 2) return [];
  const out: number[] = [];
  for (const n of g.nodes.values()) {
    if (n.kind === "c") continue;
    const hay = `${n.name}\n${n.stats.join("\n")}`.toLowerCase();
    if (want.every((w) => hay.includes(w))) out.push(n.id);
  }
  return out;
}

// ---- Stat totals ----

const NUM = /[+-]?\d+(?:\.\d+)?/g;

/** "10% increased Fire Damage" -> "#% increased Fire Damage"; numbers added up per template. */
export function sumStats(lines: Iterable<string>): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const line of lines) {
    const nums = (line.match(NUM) ?? []).map(Number);
    const key = line.replace(NUM, (m) => (m.startsWith("+") ? "+#" : "#"));
    const had = out.get(key);
    if (!had) out.set(key, nums);
    else nums.forEach((v, i) => (had[i] = (had[i] ?? 0) + v));
  }
  return out;
}

/** A template with its numbers put back: ("+# to Strength", [15]) -> "+15 to Strength". */
export function formatStat(template: string, nums: number[]): string {
  let i = 0;
  return template.replace(/\+?#/g, (m) => {
    const v = Math.round((nums[i++] ?? 0) * 100) / 100;
    return m === "+#" ? (v < 0 ? String(v) : `+${v}`) : String(v);
  });
}

/** Every stat line of a set of nodes. */
export function statLines(g: TreeGraph, ids: Iterable<number>): string[] {
  const out: string[] = [];
  for (const id of ids) out.push(...(g.nodes.get(id)?.stats ?? []));
  return out;
}

export interface StatDiff {
  template: string;
  a: number[];
  b: number[];
  /** Largest absolute difference across the numbers, for sorting. */
  size: number;
}

/** Stats that differ between two sets of lines, biggest gaps first. */
export function diffStats(a: Iterable<string>, b: Iterable<string>): StatDiff[] {
  const sa = sumStats(a);
  const sb = sumStats(b);
  const out: StatDiff[] = [];
  for (const key of new Set([...sa.keys(), ...sb.keys()])) {
    const va = sa.get(key) ?? [];
    const vb = sb.get(key) ?? [];
    const len = Math.max(va.length, vb.length, 1);
    let size = 0;
    for (let i = 0; i < len; i++) size = Math.max(size, Math.abs((va[i] ?? 0) - (vb[i] ?? 0)));
    const onlyOne = !sa.has(key) || !sb.has(key);
    if (size > 0 || onlyOne) out.push({ template: key, a: va, b: vb, size: onlyOne && size === 0 ? 1 : size });
  }
  return out.sort((x, y) => y.size - x.size || x.template.localeCompare(y.template));
}

export interface Comparison {
  onlyA: number[];
  onlyB: number[];
  both: number[];
  /** Keystones and notables only one side has. */
  notablesA: PassiveNode[];
  notablesB: PassiveNode[];
  stats: StatDiff[];
}

export function compareSets(g: TreeGraph, a: Iterable<number>, b: Iterable<number>): Comparison {
  const A = new Set([...a].filter((id) => g.nodes.has(id)));
  const B = new Set([...b].filter((id) => g.nodes.has(id)));
  const onlyA = [...A].filter((id) => !B.has(id));
  const onlyB = [...B].filter((id) => !A.has(id));
  const both = [...A].filter((id) => B.has(id));
  const big = (ids: number[]) =>
    ids
      .map((id) => g.nodes.get(id)!)
      .filter((n) => n.kind === "k" || n.kind === "n")
      .sort((x, y) => (x.kind === y.kind ? x.name.localeCompare(y.name) : x.kind === "k" ? -1 : 1));
  return { onlyA, onlyB, both, notablesA: big(onlyA), notablesB: big(onlyB), stats: diffStats(statLines(g, onlyA), statLines(g, onlyB)) };
}
