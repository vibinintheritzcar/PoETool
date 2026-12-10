// Turns a decoded PoB build (src/build/pob.ts) into loadouts: one per passive tree stage, with the
// main tree and the ascendancy split apart and ids this tree doesn't know dropped (and counted).
import type { Tree } from "../build/compare.ts";
import type { Build } from "../build/pob.ts";
import type { Loadout } from "./store.ts";

export type LoadoutDraft = Omit<Loadout, "id" | "updated"> & { dropped: number };

export function draftsFromBuild(build: Build, tree: Tree, baseName: string, source?: string): LoadoutDraft[] {
  const many = build.stages.length > 1;
  return build.stages.map((stage) => {
    const nodes: number[] = [];
    const ascNodes: number[] = [];
    let dropped = 0;
    for (const id of stage.nodes) {
      const n = tree[id];
      if (!n) {
        dropped++;
        continue;
      }
      const [, kind, asc] = n;
      if (kind === "c" || kind === "x" || kind === "m") continue;
      (asc ? ascNodes : nodes).push(id);
    }
    const kept = new Set(nodes);
    const pick = <T>(o: Record<number, T> | undefined, ok: (id: number) => boolean) => {
      const out: Record<string, T> = {};
      for (const [k, v] of Object.entries(o ?? {})) if (ok(Number(k))) out[k] = v;
      return Object.keys(out).length ? out : undefined;
    };
    const jewels = pick(stage.jewels, (id) => kept.has(id));
    return {
      name: (many ? `${baseName} · ${stage.title}` : baseName).slice(0, 60),
      className: build.className,
      ascendancy: build.ascendancy,
      nodes,
      ascNodes,
      sets: pick(stage.weaponSets, (id) => kept.has(id)),
      attrs: pick(stage.attributes, (id) => kept.has(id)),
      jewels: jewels && Object.fromEntries(Object.entries(jewels).map(([k, text]) => [k, { text, pob: true }])),
      source,
      dropped,
    };
  });
}

/** A name for an imported build: "Infernalist Fireball", else the class, else "Imported". */
export function buildName(build: Build): string {
  return [build.ascendancy ?? build.className, build.mainSkill].filter(Boolean).join(" ") || "Imported";
}
