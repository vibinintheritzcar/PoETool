// A guide stage against where the player is: which gems they still need and which passives to
// take next, in the order the tree lets them (nearest first).
import type { Build, BuildStage } from "./pob.ts";

/** [name, kind, ascendancy, stats, links]; kind: k keystone · n notable · s small · a attribute · j jewel · c class start · x ascendancy start */
export type TreeNode = [name: string, kind: string, ascendancy: string, stats: string[], links: number[]];
export type Tree = Record<string, TreeNode>;

export interface Progress {
  /** Passive node ids the player has. */
  nodes: Set<number>;
  /** Gem names the player has (lower case). */
  gems: Set<string>;
}

export interface NextPassive {
  id: number;
  name: string;
  kind: "keystone" | "notable" | "jewel";
  stats: string[];
  /** Points to spend to reach it, counting it. */
  points: number;
  /** The nodes to take on the way, ending with this one. */
  path: number[];
}

export interface StageDiff {
  missingGems: { name: string; support: boolean; group: string }[];
  /** Notables, keystones and jewel sockets on the main tree, nearest first. */
  nextPassives: NextPassive[];
  /** Ascendancy notables still to take. */
  ascendancy: NextPassive[];
  /** Passive points the guide spends that the player hasn't yet (main tree). */
  pointsLeft: number;
}

const KIND = { k: "keystone", n: "notable", j: "jewel" } as const;

export const gemKey = (name: string) => name.trim().toLowerCase();

/** The player's gems and passives from their own PoB build (every skill group in the active set). */
export function progressFromBuild(own: Build): Progress {
  const stage = own.stages[own.activeStage];
  return {
    nodes: new Set(stage?.nodes ?? []),
    gems: new Set(stage?.skills.flatMap((g) => g.gems.map((x) => gemKey(x.name))) ?? []),
  };
}

export function diffStage(stage: BuildStage, progress: Progress, tree: Tree | undefined): StageDiff {
  const missingGems: StageDiff["missingGems"] = [];
  const seen = new Set<string>();
  for (const group of stage.skills) {
    if (!group.enabled) continue;
    const head = group.gems.find((g) => !g.support)?.name ?? group.label ?? "Skills";
    for (const g of group.gems) {
      const k = gemKey(g.name);
      if (!g.enabled || progress.gems.has(k) || seen.has(k)) continue;
      seen.add(k);
      missingGems.push({ name: g.name, support: g.support, group: head });
    }
  }
  if (!tree) return { missingGems, nextPassives: [], ascendancy: [], pointsLeft: 0 };

  const wanted = new Set(stage.nodes.filter((id) => tree[id] && !progress.nodes.has(id)));
  // Walk out from what the player has (and the guide's start nodes) through the nodes still to take.
  const dist = new Map<number, number>();
  const from = new Map<number, number>();
  const queue: number[] = [];
  const seeds = [...progress.nodes, ...stage.nodes.filter((id) => tree[id]?.[1] === "c" || tree[id]?.[1] === "x")];
  for (const id of seeds) {
    if (!dist.has(id)) {
      dist.set(id, 0);
      queue.push(id);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    for (const next of tree[id]?.[4] ?? []) {
      if (!wanted.has(next) || dist.has(next)) continue;
      dist.set(next, (dist.get(id) ?? 0) + 1);
      from.set(next, id);
      queue.push(next);
    }
  }
  const nextPassives: NextPassive[] = [];
  const ascendancy: NextPassive[] = [];
  let pointsLeft = 0;
  for (const id of wanted) {
    const [name, kind, asc, stats] = tree[id];
    if (!asc && kind !== "c" && kind !== "x") pointsLeft++;
    if (!(kind in KIND)) continue;
    const path = [id];
    for (let at = from.get(id); at !== undefined && wanted.has(at); at = from.get(at)) path.unshift(at);
    const entry = { id, name, kind: KIND[kind as keyof typeof KIND], stats, points: dist.get(id) ?? 99, path };
    (asc ? ascendancy : nextPassives).push(entry);
  }
  const order = (a: NextPassive, b: NextPassive) => a.points - b.points || a.name.localeCompare(b.name);
  return { missingGems, nextPassives: nextPassives.sort(order), ascendancy: ascendancy.sort(order), pointsLeft };
}
