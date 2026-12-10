// The active Tree tab loadout as text for the chat's passive_tree tool: what it takes, what it
// adds up to, and (when asked or set) how it differs from another loadout.
import type { AscendancyTree } from "../ascendancies/data.ts";
import { compareSets, formatStat, pointsUsed, statLines, sumStats, totalPoints, type TreeGraph } from "./graph.ts";
import { activeLoadout, compareLoadout, type Loadout, type TreeState } from "./store.ts";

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
  const totals = [...sumStats([...statLines(g, a.nodes.filter((id) => g.nodes.get(id)?.kind !== "k")), ...ascTaken.flatMap((n) => n.stats)])].map(([t, v]) => formatStat(t, v));
  const keystones = a.nodes.map((id) => g.nodes.get(id)).filter((n) => n?.kind === "k");
  const lines = [
    `Active loadout "${a.name}": ${[a.ascendancy, a.className].filter(Boolean).join(" ") || "no class picked"}. ${pointsUsed(g, a.nodes)} of ${totalPoints(level ?? 100, state.questPoints)} passive points${level ? ` at level ${level}` : " (level 100)"}${asc ? `, ascendancy ${ascTaken.length}/8` : ""}.`,
    keystones.length ? `Keystones: ${keystones.map((k) => `${k!.name} (${k!.stats.join("; ")})`).join(" | ")}` : "No keystones.",
    `Notables: ${names(g, a.nodes, "n").join(", ") || "none"}. Jewel sockets: ${names(g, a.nodes, "j").length}.`,
    ascTaken.length ? `Ascendancy notables: ${ascTaken.filter((n) => n.kind === "n").map((n) => `${n.name} (${n.stats.join("; ")})`).join(" | ")}` : "",
    totals.length ? `Stat totals: ${totals.slice(0, 60).join("; ")}${totals.length > 60 ? ` (and ${totals.length - 60} more)` : ""}` : "",
    `Other loadouts: ${state.loadouts.filter((l) => l.id !== a.id).map((l) => l.name).join(", ") || "none"}.`,
  ];
  const b: Loadout | undefined = compareWith
    ? state.loadouts.find((l) => l.id !== a.id && l.name.toLowerCase() === compareWith.trim().toLowerCase()) ??
      state.loadouts.find((l) => l.id !== a.id && l.name.toLowerCase().includes(compareWith.trim().toLowerCase()))
    : compareLoadout(state);
  if (compareWith && !b) lines.push(`No other loadout called "${compareWith}".`);
  if (b) {
    const c = compareSets(g, a.nodes, b.nodes);
    lines.push(
      `Compared with "${b.name}" (${[b.ascendancy, b.className].filter(Boolean).join(" ") || "no class"}): ${pointsUsed(g, c.onlyA)} points only in "${a.name}", ${pointsUsed(g, c.onlyB)} only in "${b.name}", ${pointsUsed(g, c.both)} shared.`,
      `Notables only in "${a.name}": ${c.notablesA.map((n) => n.name).join(", ") || "none"}. Only in "${b.name}": ${c.notablesB.map((n) => n.name).join(", ") || "none"}.`,
      c.stats.length
        ? `Stat differences ("${a.name}" vs "${b.name}"): ${c.stats
            .slice(0, 30)
            .map((d) => `${d.template.replace(/\+?#/g, "#")}: ${d.a.join("/") || 0} vs ${d.b.join("/") || 0}`)
            .join("; ")}`
        : "Their passives give the same stats.",
    );
  }
  return lines.filter(Boolean).join("\n");
}
