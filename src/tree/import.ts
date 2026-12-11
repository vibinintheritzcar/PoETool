// Turns a decoded PoB build (src/build/pob.ts) into loadouts: one per passive tree stage, with the
// main tree and the ascendancy split apart and ids this tree doesn't know dropped (and counted).
import type { Tree } from "../build/compare.ts";
import type { Build } from "../build/pob.ts";
import type { Loadout } from "./store.ts";

export type LoadoutDraft = Omit<Loadout, "id" | "updated"> & { dropped: number; droppedIds: number[] };

export function draftsFromBuild(build: Build, tree: Tree, baseName: string, source?: string): LoadoutDraft[] {
  const many = build.stages.length > 1;
  return build.stages.map((stage) => {
    const nodes: number[] = [];
    const ascNodes: number[] = [];
    const droppedIds: number[] = [];
    for (const id of stage.nodes) {
      const n = tree[id];
      if (!n) {
        droppedIds.push(id);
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
      // A guide version's stage carries the version's name too ("Thrillsteel Endgame", or "Damage First · Act 1").
      name: (many ? `${baseName} · ${stage.version && stage.version !== stage.title ? `${stage.version} · ` : ""}${stage.title}` : baseName).slice(0, 60),
      className: build.className,
      ascendancy: build.ascendancy,
      nodes,
      ascNodes,
      sets: pick(stage.weaponSets, (id) => kept.has(id)),
      attrs: pick(stage.attributes, (id) => kept.has(id)),
      jewels: jewels && Object.fromEntries(Object.entries(jewels).map(([k, text]) => [k, { text, pob: true }])),
      source,
      dropped: droppedIds.length,
      droppedIds,
    };
  });
}

/** A name for an imported build: "Infernalist Fireball", else the class, else "Imported". */
export function buildName(build: Build): string {
  return [build.ascendancy ?? build.className, build.mainSkill].filter(Boolean).join(" ") || "Imported";
}

/**
 * A build's passives that this tree no longer has (a 0.5 guide on the 1.0 tree), named from the
 * tree the build was made for when it's at hand. Class starts and pictures are left out.
 */
export function missingPassives(ids: readonly number[], tree: Tree, madeFor?: Tree): { id: number; name: string; kind: string }[] {
  const out: { id: number; name: string; kind: string }[] = [];
  for (const id of ids) {
    if (tree[id]) continue;
    const old = madeFor?.[id];
    if (old && (old[1] === "c" || old[1] === "x" || old[1] === "m")) continue;
    out.push({ id, name: old?.[0] || `Passive ${id}`, kind: old?.[1] ?? "s" });
  }
  // Keystones and notables first: they're what a player notices missing.
  const rank = (k: string) => (k === "k" ? 0 : k === "n" ? 1 : k === "j" ? 2 : 3);
  return out.sort((a, b) => rank(a.kind) - rank(b.kind));
}

/** "Iron Reflexes, Heavy Buffer and 3 more": the names a player should look at first. */
export function listMissing(missing: readonly { name: string }[], show = 4): string {
  const names = [...new Set(missing.map((m) => m.name))];
  if (names.length <= show) return names.join(", ").replace(/, ([^,]*)$/, " and $1");
  return `${names.slice(0, show).join(", ")} and ${names.length - show} more`;
}
