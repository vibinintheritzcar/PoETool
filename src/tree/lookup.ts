// The chat's lookup_passive: passive tree nodes by name or stat words in the newest patch's tree,
// and what the patch before had (removed or changed), so a 1.0 question doesn't get a 0.5 answer.
import type { Tree } from "../build/compare.ts";

const KIND: Record<string, string> = { k: "keystone", n: "notable", s: "small passive", j: "jewel socket", a: "attribute passive" };

export interface PassiveHit {
  name: string;
  kind: string;
  ascendancy?: string;
  stats: string[];
  /** Missing from the newest tree: it was only in the patch before. */
  removed?: boolean;
  /** The patch before's stats, when they differ. */
  before?: string[];
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

function search(tree: Tree, query: string): [string, Tree[string]][] {
  const q = norm(query);
  const words = q.split(" ").filter((w) => w.length > 1);
  const rows = Object.entries(tree).filter(([, n]) => n[0] && n[0] !== "Start" && KIND[n[1]]);
  const exact = rows.filter(([, n]) => norm(n[0]) === q);
  if (exact.length) return exact;
  const named = rows.filter(([, n]) => norm(n[0]).includes(q));
  if (named.length) return named;
  return rows.filter(([, n]) => {
    const hay = norm(`${n[0]} ${n[3].join(" ")}`);
    return words.length > 0 && words.every((w) => hay.includes(w));
  });
}

/** Up to `limit` nodes: keystones and notables first, one row per name (the tree repeats small passives). */
export function lookupPassive(query: string, tree: Tree, before?: Tree, limit = 8): PassiveHit[] {
  if (!norm(query)) return [];
  const rank = (k: string) => (k === "k" ? 0 : k === "n" ? 1 : k === "j" ? 2 : 3);
  const seen = new Set<string>();
  const out: PassiveHit[] = [];
  const oldByName = new Map<string, Tree[string]>();
  if (before) for (const n of Object.values(before)) if (n[0] && !oldByName.has(norm(n[0]))) oldByName.set(norm(n[0]), n);
  const add = (n: Tree[string], removed: boolean) => {
    const key = `${norm(n[0])}|${n[3].join("|")}`;
    if (seen.has(key) || out.length >= limit) return;
    seen.add(key);
    const old = removed ? undefined : oldByName.get(norm(n[0]));
    const changed = old && old[3].join("|") !== n[3].join("|");
    out.push({ name: n[0], kind: KIND[n[1]] ?? "passive", ...(n[2] ? { ascendancy: n[2] } : {}), stats: n[3], ...(removed ? { removed } : {}), ...(changed ? { before: old![3] } : {}) });
  };
  const now = search(tree, query).sort((a, b) => rank(a[1][1]) - rank(b[1][1]));
  for (const [, n] of now) add(n, false);
  if (before) {
    const names = new Set(Object.values(tree).map((n) => norm(n[0])));
    for (const [, n] of search(before, query).sort((a, b) => rank(a[1][1]) - rank(b[1][1]))) if (!names.has(norm(n[0]))) add(n, true);
  }
  return out;
}

export function describePassiveLookup(hits: PassiveHit[], patch: string, prevPatch?: string): string {
  if (!hits.length) return `No passive tree node matches that in the ${patch} tree${prevPatch ? ` or the ${prevPatch} tree` : ""}.`;
  const line = (h: PassiveHit) => {
    const what = `${h.name} (${h.ascendancy ? `${h.ascendancy} ascendancy ` : ""}${h.kind})`;
    if (h.removed) return `- ${what}: NOT in the ${patch} tree; removed since ${prevPatch}. In ${prevPatch} it had: ${h.stats.join("; ")}`;
    return `- ${what}: ${h.stats.join("; ")}${h.before ? ` (changed in ${patch}; in ${prevPatch} it had: ${h.before.join("; ")})` : ""}`;
  };
  return [`Passive tree, patch ${patch} (GGG's data)${prevPatch ? `, compared with ${prevPatch}` : ""}:`, ...hits.map(line)].join("\n");
}
