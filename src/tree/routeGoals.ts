// Which notable or keystone a PoB guide heads for first (D15). PoB keeps no order, so the app works
// out the paths itself (route.ts) and only asks the AI, once per guide with the player's key, to
// rank the guide's goals: from their stats, the build's main skill, and how maxroll guides for the
// same ascendancy order theirs. The answer is cached in localStorage.
import { askJson } from "../ai/agent.ts";
import { loadTree } from "../build/load.ts";
import { replayPassives, type Planner } from "../build/maxroll.ts";
import type { Build } from "../build/pob.ts";
import type { TreeGraph } from "./graph.ts";

const KEY = "ec.route.goals";
const GOAL = new Set(["n", "k", "j"]);

/** A short fingerprint of a guide code, for the cache. */
export function guideKey(code: string): string {
  let h = 5381;
  for (let i = 0; i < code.length; i++) h = ((h << 5) + h + code.charCodeAt(i)) | 0;
  return `${code.length}:${(h >>> 0).toString(36)}`;
}

export function cachedGoals(code: string): number[] | undefined {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number[]>;
    return all[guideKey(code)];
  } catch {
    return undefined;
  }
}

function saveGoals(code: string, ids: number[]) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number[]>;
    // Keep the cache small: the 20 most recent guides.
    const kept = Object.entries(all).slice(-19);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...kept, [guideKey(code), ids]])));
  } catch {
    /* storage full or blocked: the order just isn't remembered */
  }
}

/** The guide's goals (notables, keystones, sockets) on the main tree, first stage first. */
export function guideGoals(build: Pick<Build, "stages">, graph: TreeGraph): number[] {
  const out: number[] = [];
  for (const s of build.stages) for (const id of s.nodes) if (GOAL.has(graph.nodes.get(id)?.kind ?? "") && !out.includes(id)) out.push(id);
  return out;
}

/** How up to two maxroll guides for this ascendancy order their notables and keystones (by name). */
async function maxrollExamples(ascendancy: string | undefined, graph: TreeGraph): Promise<string[]> {
  if (!ascendancy) return [];
  try {
    const list = (await (await fetch("/api/maxroll/guides")).json()) as { slug: string; title: string; ascendancy?: string }[];
    const same = list.filter((g) => g.ascendancy?.toLowerCase() === ascendancy.toLowerCase()).slice(0, 2);
    const tree = (await loadTree()).nodes;
    const out: string[] = [];
    for (const g of same) {
      const page = (await (await fetch(`/api/maxroll/guide/${g.slug}`)).json()) as { planners?: string[] };
      if (!page.planners?.[0]) continue;
      const p = (await (await fetch(`/api/maxroll/planner/${page.planners[0]}`)).json()) as Planner;
      const prof = p.profiles.at(-1);
      if (!prof) continue;
      const names = replayPassives(prof.passives, tree)
        .nodes.filter((id) => GOAL.has(graph.nodes.get(id)?.kind ?? ""))
        .map((id) => graph.nodes.get(id)!.name);
      if (names.length) out.push(`${g.title}: ${names.slice(0, 25).join(" → ")}`);
    }
    return out;
  } catch {
    return [];
  }
}

export function parseGoalOrder(reply: string, goals: readonly number[], graph: TreeGraph): number[] | undefined {
  const m = /\{[\s\S]*\}/.exec(reply);
  if (!m) return undefined;
  try {
    const order = (JSON.parse(m[0]) as { order?: unknown }).order;
    if (!Array.isArray(order)) return undefined;
    const byName = new Map(goals.map((id) => [graph.nodes.get(id)!.name.toLowerCase(), id]));
    const ids = order.map((n) => byName.get(String(n).trim().toLowerCase())).filter((id): id is number => id !== undefined);
    const unique = [...new Set(ids)];
    if (unique.length < Math.min(3, goals.length)) return undefined;
    // Goals the model left out keep their place after the ranked ones.
    return [...unique, ...goals.filter((id) => !unique.includes(id))];
  } catch {
    return undefined;
  }
}

/** Asks the AI to rank the guide's goals, then caches the order for this guide. */
export async function rankGoals(code: string, build: Build, graph: TreeGraph, signal?: AbortSignal): Promise<{ ids: number[]; cost: number }> {
  const goals = guideGoals(build, graph);
  const examples = await maxrollExamples(build.ascendancy, graph);
  const list = goals.map((id) => {
    const n = graph.nodes.get(id)!;
    return `- ${n.name} (${n.kind === "k" ? "keystone" : n.kind === "j" ? "jewel socket" : "notable"}): ${n.stats.join("; ") || "no stats"}`;
  });
  const prompt = [
    `A Path of Exile 2 build guide: ${[build.ascendancy, build.className].filter(Boolean).join(" ")}${build.mainSkill ? `, main skill ${build.mainSkill}` : ""}.`,
    "It takes these notables, keystones and jewel sockets but doesn't say in which order. The app finds the shortest paths itself; you only decide which to head for first while levelling.",
    list.join("\n"),
    examples.length ? `How maxroll guides for the same ascendancy order theirs (first to last):\n${examples.join("\n")}` : "",
    'Rank them: damage for the main skill and survival early, luxuries late. Answer with JSON only: {"order": ["name", "name", …]} using the names exactly as written above.',
  ]
    .filter(Boolean)
    .join("\n\n");
  const { value, cost } = await askJson(prompt, (r) => parseGoalOrder(r, goals, graph), "The model's answer wasn't an order. Try again, or pick another model.", signal);
  saveGoals(code, value);
  return { ids: value, cost };
}
