import type { AscendancyTree } from "../ascendancies/data.ts";
import type { Tree } from "../build/compare.ts";
import { addLoadout, type Loadout, type TreeState } from "./store.ts";

const FORMAT = "exile-companion-loadouts";
type PortableLoadout = Omit<Loadout, "id" | "updated">;

export function exportLoadouts(state: TreeState, treeVersion: string): string {
  const loadouts = state.loadouts.map(({ id: _id, updated: _updated, ...loadout }) => loadout);
  return JSON.stringify({ format: FORMAT, version: 1, treeVersion, loadouts }, null, 2);
}

const validIds = (ids: unknown): ids is number[] =>
  Array.isArray(ids) && ids.every((id) => Number.isSafeInteger(id) && id > 0);

export function importLoadouts(state: TreeState, json: string, tree: Tree, treeVersion: string, ascendancies: readonly AscendancyTree[] = []) {
  let backup: { format?: string; version?: number; treeVersion?: string; loadouts?: PortableLoadout[] } | null;
  try {
    backup = JSON.parse(json);
  } catch {
    throw new Error("This file isn't a valid loadout backup.");
  }
  if (backup?.format !== FORMAT || !Array.isArray(backup.loadouts) || !backup.loadouts.length) {
    throw new Error("Choose a loadout backup exported from Exile Companion.");
  }
  if (backup.version !== 1) throw new Error("This backup format needs a different version of Exile Companion.");

  let skipped = 0;
  const drafts = backup.loadouts.map((loadout) => {
    if (!loadout || typeof loadout.name !== "string" || !validIds(loadout.nodes) || !validIds(loadout.ascNodes)) {
      throw new Error("This backup contains an invalid loadout.");
    }
    const nodes = loadout.nodes.filter((id) => {
      const node = tree[id];
      return !!node && !node[2] && !["c", "x", "m"].includes(node[1]);
    });
    const ascendancy = typeof loadout.ascendancy === "string" ? loadout.ascendancy.slice(0, 80) : undefined;
    const ascTree = ascendancies.find((a) => a.name === ascendancy);
    const saved = new Set(loadout.ascNodes);
    // Choice IDs live only in the ascendancy export. Keep one pick per allocated owner.
    const picks = new Set<number>();
    for (const node of ascTree?.nodes ?? []) {
      const pick = saved.has(node.id) && node.variants?.find((v) => saved.has(v.id));
      if (pick) picks.add(pick.id);
    }
    const ascNodes = loadout.ascNodes.filter((id) => {
      if (picks.has(id)) return true;
      if (!ascendancy || tree[id]?.[2] !== ascendancy || tree[id][1] === "x") return false;
      const needs = ascTree?.nodes.find((node) => node.id === id)?.needs;
      return !needs?.length || needs.some((required) => picks.has(required));
    });
    skipped += loadout.nodes.length + loadout.ascNodes.length - nodes.length - ascNodes.length;
    return {
      name: loadout.name,
      className: typeof loadout.className === "string" ? loadout.className.slice(0, 80) : undefined,
      ascendancy,
      nodes,
      ascNodes,
      sets: loadout.sets,
      attrs: loadout.attrs,
      jewels: loadout.jewels,
      source: typeof loadout.source === "string" ? loadout.source.slice(0, 200) : undefined,
    };
  });
  return {
    state: drafts.reduce((next, draft) => addLoadout(next, draft), state),
    count: drafts.length,
    skipped,
    previousPatch: typeof backup.treeVersion === "string" && backup.treeVersion !== treeVersion,
  };
}
