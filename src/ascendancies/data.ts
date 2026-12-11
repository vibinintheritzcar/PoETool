// Ascendancy trees and patch-over-patch diffs from public/data/ascendancies.json
// (built from PathOfBuildingCommunity/PathOfBuilding-PoE2 by tools/data/build-tree.mjs).

export interface AscendancyNode {
  id: number;
  name: string;
  /** x = ascendancy start, n = notable, s = small passive */
  kind: "x" | "n" | "s";
  /** Normalized SVG coordinates (0..1000). */
  x: number;
  y: number;
  icon?: string;
  stats: string[];
  links: number[];
  change?: "new" | "reworked";
  prevStats?: string[];
  /** Takeable only once one of these choices is picked (Master at Arms' style notables). */
  needs?: number[];
  /** A choice made on this node once taken (Lessons in War's three skills). */
  variants?: { id: number; name: string }[];
}

export interface RemovedAscendancyNode {
  name: string;
  kind: "n" | "s";
  stats: string[];
}

export interface AscendancyTree {
  name: string;
  className: string;
  isNew?: boolean;
  changedNotables: number;
  nodes: AscendancyNode[];
  removed?: RemovedAscendancyNode[];
}

export interface AscendancyData {
  source: string;
  licence: string;
  version: string;
  prevVersion?: string;
  built: string;
  ascendancies: AscendancyTree[];
}

const CLASS_ORDER = ["Warrior", "Monk", "Ranger", "Huntress", "Mercenary", "Duelist", "Shadow", "Witch", "Sorceress", "Druid"];

let cache: Promise<AscendancyData> | undefined;
const older = new Map<string, Promise<AscendancyData>>();

/** The newest patch's ascendancies, or an older patch's ("0_5", from ascendancies-0_5.json). */
export function loadAscendancies(version?: string): Promise<AscendancyData> {
  if (version) {
    return loadAscendancies().then((newest) => {
      if (version === newest.version) return newest;
      let p = older.get(version);
      if (!p) {
        p = fetch(`/data/ascendancies-${version}.json`).then((res) => {
          if (!res.ok) throw new Error(`Couldn't load ascendancies (${res.status})`);
          return res.json() as Promise<AscendancyData>;
        });
        older.set(version, p);
        p.catch(() => older.delete(version));
      }
      return p;
    });
  }
  if (!cache) {
    cache = fetch("/data/ascendancies.json").then((res) => {
      if (!res.ok) throw new Error(`Couldn't load ascendancies (${res.status})`);
      return res.json() as Promise<AscendancyData>;
    });
    cache.catch(() => {
      cache = undefined;
    });
  }
  return cache;
}

/** "0_5" -> "0.5" */
export function formatPatch(version: string | undefined): string {
  return version ? version.replace(/_/g, ".") : "";
}

/** "Blood Mage" -> "blood-mage" for shareable #/ascendancies/<slug> URLs. */
export function ascendancySlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Match an ascendancy from a URL slug, e.g. "blood-mage" -> Blood Mage. */
export function findAscendancyBySlug(trees: AscendancyTree[], slug: string | undefined): AscendancyTree | undefined {
  if (!slug) return undefined;
  const target = ascendancySlug(slug);
  return trees.find((t) => ascendancySlug(t.name) === target);
}

/** Extract the optional slug from "#/ascendancies/blood-mage". */
export function slugFromHash(hash: string): string | undefined {
  const m = /^#\/?ascendancies\/([^/?#]+)/i.exec(hash);
  return m ? decodeURIComponent(m[1]) : undefined;
}

/** Group ascendancies by base class in a predictable order. */
export function groupByClass(trees: AscendancyTree[]): { className: string; trees: AscendancyTree[] }[] {
  const map = new Map<string, AscendancyTree[]>();
  for (const t of trees) {
    const arr = map.get(t.className) ?? [];
    arr.push(t);
    map.set(t.className, arr);
  }
  const rank = (c: string) => {
    const i = CLASS_ORDER.indexOf(c);
    return i === -1 ? 999 : i;
  };
  return [...map.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
    .map(([className, list]) => ({ className, trees: list.sort((a, b) => a.name.localeCompare(b.name)) }));
}

/** Find an ascendancy by exact or partial name (case-insensitive). */
export function findAscendancy(trees: AscendancyTree[], query: string): AscendancyTree | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  return (
    trees.find((t) => t.name.toLowerCase() === q) ??
    trees.find((t) => t.name.toLowerCase().includes(q)) ??
    trees.find((t) => t.className.toLowerCase() === q)
  );
}

/** Number of allocated ascendancy points (the start node is free). */
export function pointsSpent(tree: AscendancyTree, allocated: ReadonlySet<number>): number {
  const startId = tree.nodes.find((n) => n.kind === "x")?.id;
  const ids = new Set(tree.nodes.map((n) => n.id));
  let count = 0;
  // A picked choice rides in the plan as its id, but it costs no point.
  for (const id of allocated) if (id !== startId && ids.has(id)) count++;
  return count;
}

/** The choice picked on a node (its id), if any. Picks are kept in the plan as their ids. */
export function pickedVariant(node: AscendancyNode, allocated: ReadonlySet<number>): number | undefined {
  return node.variants?.find((v) => allocated.has(v.id))?.id;
}

/** The choices a node waits on, by name ("Forge of the Molten One"), and whether one is picked. */
export function nodeNeeds(tree: AscendancyTree, node: AscendancyNode, allocated: ReadonlySet<number>): { names: string[]; owner?: AscendancyNode; met: boolean } | undefined {
  if (!node.needs?.length) return undefined;
  const owner = tree.nodes.find((n) => n.variants?.some((v) => node.needs!.includes(v.id)));
  const names = node.needs.map((id) => owner?.variants?.find((v) => v.id === id)?.name ?? `choice ${id}`);
  return { names, owner, met: node.needs.some((id) => allocated.has(id)) };
}

/** Drops picks whose node isn't taken and nodes whose pick is gone, then anything cut off. */
function tidy(tree: AscendancyTree, allocated: Set<number>): Set<number> {
  const byId = new Map(tree.nodes.map((n) => [n.id, n]));
  const start = tree.nodes.find((n) => n.kind === "x");
  if (!start) return allocated;
  for (let changed = true; changed; ) {
    changed = false;
    const reachable = new Set<number>([start.id]);
    const queue = [start.id];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const nb of byId.get(cur)?.links ?? []) {
        const n = byId.get(nb);
        if (!allocated.has(nb) || reachable.has(nb) || (n?.needs && !n.needs.some((id) => allocated.has(id)))) continue;
        reachable.add(nb);
        queue.push(nb);
      }
    }
    const picks = new Set<number>();
    for (const id of reachable) for (const v of byId.get(id)?.variants ?? []) if (allocated.has(v.id)) picks.add(v.id);
    const next = new Set([...reachable, ...picks]);
    if (next.size !== allocated.size) changed = true;
    allocated = next;
  }
  return allocated;
}

/** Picks one of a taken node's choices (or clears it with undefined), dropping what needed the old one. */
export function pickVariant(tree: AscendancyTree, allocated: ReadonlySet<number>, nodeId: number, variantId: number | undefined): Set<number> {
  const node = tree.nodes.find((n) => n.id === nodeId);
  if (!node?.variants || !allocated.has(nodeId)) return new Set(allocated);
  const next = new Set(allocated);
  for (const v of node.variants) next.delete(v.id);
  if (variantId !== undefined && node.variants.some((v) => v.id === variantId)) next.add(variantId);
  return tidy(tree, next);
}

/**
 * Toggle a node in an 8-point ascendancy plan.
 * - Clicking an unallocated node allocates the shortest path from currently allocated nodes (or start),
 *   if it fits within maxPoints.
 * - Clicking an allocated node removes it and prunes any nodes no longer connected to the start.
 */
export function toggleAscendancyNode(
  tree: AscendancyTree,
  allocated: ReadonlySet<number>,
  nodeId: number,
  maxPoints = 8,
): Set<number> {
  const byId = new Map(tree.nodes.map((n) => [n.id, n]));
  const start = tree.nodes.find((n) => n.kind === "x");
  if (!start || !byId.has(nodeId) || nodeId === start.id) return new Set(allocated);

  const next = new Set(allocated);
  next.add(start.id);

  if (next.has(nodeId)) {
    next.delete(nodeId);
    // Prune disconnected nodes (and picks on refunded nodes).
    return tidy(tree, next);
  }
  // A style notable waits for its pick.
  const target = byId.get(nodeId);
  if (target?.needs && !target.needs.some((id) => next.has(id))) return new Set(allocated);

  // BFS from all currently allocated nodes to find the shortest path to nodeId.
  const parent = new Map<number, number>();
  const visited = new Set<number>(next);
  const queue = [...next];
  let found = false;
  while (queue.length && !found) {
    const cur = queue.shift()!;
    for (const nb of byId.get(cur)?.links ?? []) {
      if (visited.has(nb)) continue;
      const n = byId.get(nb);
      // Walk only through nodes that can be taken now.
      if (nb !== nodeId && n?.needs && !n.needs.some((id) => next.has(id))) continue;
      visited.add(nb);
      parent.set(nb, cur);
      if (nb === nodeId) {
        found = true;
        break;
      }
      queue.push(nb);
    }
  }
  if (!found) return new Set(allocated);

  const toAdd: number[] = [];
  let cur: number | undefined = nodeId;
  while (cur !== undefined && !next.has(cur)) {
    toAdd.push(cur);
    cur = parent.get(cur);
  }
  if (pointsSpent(tree, next) + toAdd.length > maxPoints) return new Set(allocated);
  for (const id of toAdd) next.add(id);
  return next;
}
