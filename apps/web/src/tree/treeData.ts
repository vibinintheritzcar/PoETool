// The passive tree catalogue, fetched once and shared by the tree view and the plan.
import { useEffect, useState } from "react";
import type { TreeData, TreeNode } from "./TreeView.tsx";

let cache: Promise<TreeData> | null = null;

export function findPassives(nodes: TreeNode[], search: string): TreeNode[] {
  const query = search.trim().toLowerCase();
  if (query.length < 2) return [];
  const names: TreeNode[] = [];
  const stats: TreeNode[] = [];
  for (const node of nodes) {
    if (node.a) continue;
    if (node.n.toLowerCase().includes(query)) names.push(node);
    else if (node.s.some((line) => line.toLowerCase().includes(query))) stats.push(node);
  }
  return [...names, ...stats];
}

export function loadTreeData(): Promise<TreeData> {
  cache ??= fetch(`${import.meta.env.BASE_URL}catalog/tree-latest.json`)
    .then((r) => {
      if (!r.ok) throw new Error("The passive tree data is missing. Run pnpm catalog:tree.");
      return r.json() as Promise<TreeData>;
    })
    .catch((err: unknown) => {
      cache = null;
      throw err;
    });
  return cache;
}

/** The tree catalogue once it has loaded; null until then or if it fails. */
export function useTreeData(enabled = true): TreeData | null {
  const [data, setData] = useState<TreeData | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    loadTreeData().then(
      (d) => live && setData(d),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [enabled]);
  return data;
}
