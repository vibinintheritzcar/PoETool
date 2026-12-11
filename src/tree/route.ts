// The guide's passive route: every main-tree passive the guide takes, in the order to take them, so
// the Tree tab can show the guide's tree at any level and the next few points to take (D15).
//
// Maxroll planners keep the author's order (Build.ordered). PoB codes don't keep one, so the order
// is worked out: shortest paths over the guide's own passives, heading for one notable, keystone or
// jewel socket at a time. Which goal comes first is `goals` (the AI's pick, see routeGoals.ts), else
// the nearest one.
import type { Build, BuildStage } from "../build/pob.ts";
import { classStart, type TreeGraph } from "./graph.ts";

export interface GuideRoute {
  /** Main-tree passives in the order the guide takes them. */
  order: number[];
  /** True when the guide gave the order (maxroll); false when it was worked out. */
  given: boolean;
}

const BIG = new Set(["n", "k", "j"]);

/** The route through every stage: each stage adds what it has that the earlier ones didn't. */
export function buildRoute(build: Pick<Build, "stages" | "className" | "ordered">, graph: TreeGraph, goals?: readonly number[]): GuideRoute {
  const start = classStart(graph, build.className);
  const order: number[] = [];
  const have = new Set<number>(start !== undefined ? [start] : []);
  const rank = new Map((goals ?? []).map((id, i) => [id, i]));
  for (const stage of build.stages) {
    const adds = stage.nodes.filter((id) => !have.has(id) && graph.nodes.get(id) && graph.nodes.get(id)!.kind !== "c");
    const next = build.ordered ? adds : inferOrder(graph, have, adds, rank);
    for (const id of next) {
      if (have.has(id)) continue;
      have.add(id);
      order.push(id);
    }
  }
  return { order, given: !!build.ordered };
}

/**
 * Orders `adds` so every prefix stays connected to `have`: walk to the best goal (the lowest rank,
 * else the nearest notable, keystone or socket) along the shortest path through `adds`, repeat.
 */
export function inferOrder(graph: TreeGraph, have: ReadonlySet<number>, adds: readonly number[], rank: ReadonlyMap<number, number> = new Map()): number[] {
  const remaining = new Set(adds);
  const cur = new Set(have);
  const out: number[] = [];
  while (remaining.size) {
    // Breadth-first from what's taken, only through the guide's passives.
    const parent = new Map<number, number | undefined>();
    const dist = new Map<number, number>();
    let frontier = [...cur];
    for (const id of frontier) dist.set(id, 0);
    const reached: number[] = [];
    for (let d = 1; frontier.length; d++) {
      const nextFrontier: number[] = [];
      for (const id of frontier) {
        for (const to of graph.nodes.get(id)?.links ?? []) {
          if (!remaining.has(to) || dist.has(to)) continue;
          dist.set(to, d);
          parent.set(to, id);
          reached.push(to);
          nextFrontier.push(to);
        }
      }
      frontier = nextFrontier;
    }
    if (!reached.length) {
      // Not connected to anything taken (a stage that respecs, or ids this tree lacks): keep the guide's order.
      for (const id of adds) if (remaining.has(id)) out.push(id);
      break;
    }
    const big = reached.filter((id) => BIG.has(graph.nodes.get(id)!.kind));
    const pool = big.length ? big : reached;
    const goal = pool.reduce((best, id) => {
      const rb = rank.get(best) ?? Infinity;
      const ri = rank.get(id) ?? Infinity;
      if (ri !== rb) return ri < rb ? id : best;
      return dist.get(id)! < dist.get(best)! ? id : best;
    });
    const path: number[] = [];
    for (let at: number | undefined = goal; at !== undefined && !cur.has(at); at = parent.get(at)) path.push(at);
    for (const id of path.reverse()) {
      out.push(id);
      cur.add(id);
      remaining.delete(id);
    }
  }
  return out;
}

/** Quest points by a level, roughly: none at level 1, all 24 by the end of the campaign (about 65). */
export function questPointsAt(level: number, max = 24): number {
  return Math.min(max, Math.max(0, Math.round(((level - 1) / 64) * 24)));
}

/** Ascendancy points by a level, roughly: two per trial, the trials coming at about 22, 35, 55 and 70. */
export function ascendancyPointsAt(level: number): number {
  return [22, 35, 55, 70].filter((l) => level >= l).length * 2;
}

/** Passive points at a level, counting quest points as the campaign gives them. */
export function guidePointsAt(level: number, maxQuest = 24): number {
  const lvl = Math.min(Math.max(Math.round(level), 1), 100);
  return lvl - 1 + questPointsAt(lvl, maxQuest);
}

/** The stage a level is in: the last one whose level is at or below it (stages with no level follow the one before). */
export function stageAt(stages: readonly Pick<BuildStage, "level">[], level: number): number {
  let at = 0;
  let last = -Infinity;
  stages.forEach((s, i) => {
    const l = s.level ?? last;
    if (l <= level && l >= last) at = i;
    if (s.level !== undefined) last = Math.max(last, s.level);
  });
  return at;
}

export interface GuideAtLevel {
  stage: number;
  /** The guide's main-tree passives at this level. */
  nodes: number[];
  /** Points those passives cost (weapon set passives as PoB counts them), and the points the level gives. */
  used: number;
  points: number;
  /** The guide's passives you don't have, in route order, with the level the guide takes each at. */
  next: { id: number; level: number }[];
}

/**
 * The guide's tree at a level: its route taken in order until the points run out. Passives an
 * earlier stage had and this stage refunds are left out; passives of later stages come in order.
 */
export function guideAt(
  route: GuideRoute,
  build: Pick<Build, "stages">,
  graph: TreeGraph,
  level: number,
  mine: ReadonlySet<number> = new Set(),
  opts: { maxQuest?: number; nextCount?: number } = {},
): GuideAtLevel {
  const stage = stageAt(build.stages, level);
  const inStage = new Set(build.stages[stage]?.nodes ?? []);
  const seenBefore = new Set<number>();
  for (let i = 0; i <= stage; i++) for (const id of build.stages[i]?.nodes ?? []) seenBefore.add(id);
  const sets = build.stages[stage]?.weaponSets ?? {};
  // Kept: in this stage, or not reached yet (a later stage's). Refunded: an earlier stage's this one dropped.
  const keep = route.order.filter((id) => inStage.has(id) || !seenBefore.has(id));
  const cost = counter(graph, sets);
  const points = guidePointsAt(level, opts.maxQuest);
  const nodes: number[] = [];
  for (const id of keep) {
    if (!cost.fits(id, points)) break;
    cost.add(id);
    nodes.push(id);
  }
  // The level each kept passive comes at, for the "next" list.
  const next: { id: number; level: number }[] = [];
  const all = counter(graph, sets);
  let lvl = 1;
  for (const id of keep) {
    all.add(id);
    while (lvl < 100 && guidePointsAt(lvl, opts.maxQuest) < all.used()) lvl++;
    if (!mine.has(id) && next.length < (opts.nextCount ?? 5)) next.push({ id, level: lvl });
  }
  return { stage, nodes, used: cost.used(), points, next };
}

export interface RouteStep {
  /** The notable, keystone or socket the step heads for (else the last passive of the step). */
  goal: number;
  level: number;
  /** All the step's passives, travel ones first. */
  ids: number[];
}

/** Folds travel passives into the notable, keystone or socket they lead to: "Brutal, via 3 passives". */
export function routeSteps(graph: TreeGraph, next: readonly { id: number; level: number }[], max = 5): RouteStep[] {
  const steps: RouteStep[] = [];
  let ids: number[] = [];
  for (const n of next) {
    ids.push(n.id);
    if (BIG.has(graph.nodes.get(n.id)?.kind ?? "")) {
      steps.push({ goal: n.id, level: n.level, ids });
      ids = [];
      if (steps.length >= max) return steps;
    }
  }
  if (ids.length && steps.length < max) steps.push({ goal: ids.at(-1)!, level: next.find((n) => n.id === ids.at(-1))!.level, ids });
  return steps;
}

/** Counts points as PoB does: the main tree plus the bigger weapon set. */
function counter(graph: TreeGraph, sets: Record<number, 1 | 2>) {
  let main = 0;
  const set = [0, 0, 0];
  const costOf = (id: number) => (graph.nodes.get(id)?.kind === "c" ? 0 : 1);
  const used = () => main + Math.max(set[1], set[2]);
  return {
    used,
    fits(id: number, points: number) {
      const w = sets[id];
      if (!costOf(id)) return true;
      if (w) return main + Math.max(set[w] + 1, set[3 - w]) <= points;
      return main + 1 + Math.max(set[1], set[2]) <= points;
    },
    add(id: number) {
      if (!costOf(id)) return;
      const w = sets[id];
      if (w) set[w]++;
      else main++;
    },
  };
}
