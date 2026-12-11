// The active Tree tab loadout as text for the chat's passive_tree tool: what it takes, what it
// adds up to, and (when asked or set) how it differs from another loadout.
import type { AscendancyTree } from "../ascendancies/data.ts";
import { ATTRIBUTES, compareSets, formatStat, pointSplit, pointsUsed, sumStats, totalPoints, type TreeGraph } from "./graph.ts";
import { jewelLines, parseJewel, treeStatLines } from "./jewels.ts";
import { activeLoadout, attrsOf, compareLoadout, compareLoadoutStats, setsOf, type Loadout, type TreeState } from "./store.ts";

const names = (g: TreeGraph, ids: number[], kinds: string) =>
  ids
    .map((id) => g.nodes.get(id))
    .filter((n) => n && kinds.includes(n.kind))
    .map((n) => n!.name);

export function describeTree(g: TreeGraph, ascendancies: AscendancyTree[], state: TreeState, level: number | undefined, compareWith?: string): string {
  const a = activeLoadout(state);
  if (!a) return "The player has no passive tree loadouts yet. Suggest the Tree tab: they can click passives or import a PoB code there.";
  const asc = ascendancies.find((t) => t.name === a.ascendancy);
  const ascTaken = asc?.nodes.filter((n) => n.kind !== "x" && a.ascNodes.includes(n.id)) ?? [];
  const sets = setsOf(a);
  const attrs = attrsOf(a);
  const main = a.nodes.filter((id) => !sets.has(id));
  const inSet = (s: number) => a.nodes.filter((id) => sets.get(id) === s);
  const jewels = Object.entries(a.jewels ?? {})
    .filter(([id]) => a.nodes.includes(Number(id)))
    .map(([, j]) => parseJewel(j))
    .filter((j) => !!j);
  const tree = treeStatLines(g, main.filter((id) => g.nodes.get(id)?.kind !== "k"), { attrs, jewels: a.jewels, allocated: a.nodes, own: true });
  const totals = [...sumStats([...tree.lines, ...ascTaken.flatMap((n) => n.stats)])].map(([t, v]) => formatStat(t, v));
  const keystones = a.nodes.map((id) => g.nodes.get(id)).filter((n) => n?.kind === "k");
  const split = pointSplit(g, a.nodes, sets);
  const attrCount = [1, 2, 3].map((v) => [...attrs].filter(([id, x]) => x === v && a.nodes.includes(id)).length);
  const lines = [
    `Active loadout "${a.name}": ${[a.ascendancy, a.className].filter(Boolean).join(" ") || "no class picked"}. ${split.used} of ${totalPoints(level ?? 100, state.questPoints)} passive points${level ? ` at level ${level}` : " (level 100)"}${asc ? `, ascendancy ${ascTaken.length}/8` : ""}.`,
    split.set1 || split.set2 ? `Weapon set passives: set I ${split.set1}/${state.questPoints}, set II ${split.set2}/${state.questPoints} (each weapon set's passives only apply while that set is in use).` : "",
    keystones.length ? `Keystones: ${keystones.map((k) => `${k!.name} (${k!.stats.join("; ")})`).join(" | ")}` : "No keystones.",
    `Notables: ${names(g, main, "n").join(", ") || "none"}. Jewel sockets: ${names(g, a.nodes, "j").length}.`,
    ...[1, 2].map((s) => (inSet(s).length ? `Weapon set ${s === 1 ? "I" : "II"} only: ${treeStatLines(g, inSet(s), { attrs, jewels: a.jewels, allocated: a.nodes }).lines.join("; ")}` : "")),
    attrCount.some(Boolean) ? `Attribute nodes: ${attrCount.map((c, i) => `${c} ${ATTRIBUTES[i]}`).join(", ")}.` : "",
    jewels.length ? `Jewels: ${jewels.map((j) => `${j.name}${j.baseType && j.baseType !== j.name ? ` (${j.baseType})` : ""}: ${jewelLines(j).join("; ")}`).join(" | ")}` : "",
    ascTaken.length ? `Ascendancy notables: ${ascTaken.filter((n) => n.kind === "n").map((n) => `${n.name} (${n.stats.join("; ")})`).join(" | ")}` : "",
    tree.notes.length ? `Not counted: ${tree.notes.join(" ")}` : "",
    totals.length ? `Stat totals (main tree, ascendancy and jewels, with jewel radius effects): ${totals.slice(0, 60).join("; ")}${totals.length > 60 ? ` (and ${totals.length - 60} more)` : ""}` : "",
    `Other loadouts: ${state.loadouts.filter((l) => l.id !== a.id).map((l) => l.name).join(", ") || "none"}.`,
  ];
  const b: Loadout | undefined = compareWith
    ? state.loadouts.find((l) => l.id !== a.id && l.name.toLowerCase() === compareWith.trim().toLowerCase()) ??
      state.loadouts.find((l) => l.id !== a.id && l.name.toLowerCase().includes(compareWith.trim().toLowerCase()))
    : compareLoadout(state);
  if (compareWith && !b) lines.push(`No other loadout called "${compareWith}".`);
  if (b) {
    const c = compareSets(g, a.nodes, b.nodes);
    const groups = compareLoadoutStats(g, a, b);
    const labels = ["Main tree", "Weapon set I only", "Weapon set II only"];
    lines.push(
      `Compared with "${b.name}" (${[b.ascendancy, b.className].filter(Boolean).join(" ") || "no class"}): ${pointsUsed(g, c.onlyA)} points only in "${a.name}", ${pointsUsed(g, c.onlyB)} only in "${b.name}", ${pointsUsed(g, c.both)} shared.`,
      `Notables only in "${a.name}": ${c.notablesA.map((n) => n.name).join(", ") || "none"}. Only in "${b.name}": ${c.notablesB.map((n) => n.name).join(", ") || "none"}.`,
      ...(groups.length
        ? groups.map(({ mode, stats }) =>
            `${labels[mode]} passive stat differences ("${a.name}" vs "${b.name}"): ${stats
              .slice(0, 10)
              .map((d) => `${d.template.replace(/\+?#/g, "#")}: ${d.a.join("/") || 0} vs ${d.b.join("/") || 0}`)
              .join("; ")}`,
          )
        : ["Their main tree and weapon set passives give the same stats."]),
    );
  }
  return lines.filter(Boolean).join("\n");
}
