// Progress read from the game's log by the overlay (D22): the passives the player took since their
// last respec, by the game's own names, and the area they're in. This turns them into what the app
// keeps: ticked guide passives, a "From the game" tree loadout and the card's "Where".
import type { BuildState } from "./store.ts";
import type { Tree } from "./compare.ts";
import type { TreeIds } from "./planner.ts";
import { addLoadout, patchLoadout, type Loadout, type TreeState } from "../tree/store.ts";

/** What the overlay sends: see `levels::Progress` in the overlay. */
export interface GameProgress {
  name?: string | null;
  class?: string | null;
  level?: number | null;
  passives: string[];
  /** The passives go back to a respec or the character's start: they're the whole tree. */
  complete?: boolean;
  area?: string | null;
  areaLevel?: number | null;
  at?: number;
}

/** A well-formed progress detail, or undefined. */
export function readGameProgress(d: unknown): GameProgress | undefined {
  if (!d || typeof d !== "object") return undefined;
  const p = d as Record<string, unknown>;
  if (typeof p.name !== "string" || !p.name || !Array.isArray(p.passives)) return undefined;
  const passives = p.passives.filter((x): x is string => typeof x === "string" && /^[A-Za-z0-9_]{1,64}$/.test(x));
  return {
    name: p.name,
    class: typeof p.class === "string" ? p.class : undefined,
    level: Number.isInteger(p.level) ? (p.level as number) : undefined,
    passives,
    complete: p.complete === true,
    area: typeof p.area === "string" ? p.area : undefined,
    areaLevel: Number.isInteger(p.areaLevel) ? (p.areaLevel as number) : undefined,
    at: typeof p.at === "number" ? p.at : undefined,
  };
}

/** The game's passive names as tree numbers, split into the main tree and the ascendancy. */
export function gameNodes(passives: string[], ids: TreeIds, tree: Tree): { nodes: number[]; ascNodes: number[]; unknown: number } {
  const nodes: number[] = [];
  const ascNodes: number[] = [];
  let unknown = 0;
  for (const p of passives) {
    const n = ids.passives[p];
    const node = n === undefined ? undefined : tree[String(n)];
    if (!node) {
      unknown++;
      continue;
    }
    (node[2] ? ascNodes : nodes).push(n);
  }
  return { nodes: [...new Set(nodes)], ascNodes: [...new Set(ascNodes)], unknown };
}

/**
 * Ticks the guide passives the game says are taken. Only ticks the log itself added (`added`) can
 * come off again: after a respec, or when the log is now about another character. Ticks the player
 * made by hand stay, even once the log has seen the same passive.
 */
export function gameTicks(state: BuildState, name: string, nodes: number[], complete: boolean): Partial<BuildState> | undefined {
  const keys = nodes.map((n) => `node:${n}`);
  const prev = state.game;
  const sameChar = prev?.name === name;
  // Saved before `added` existed: everything the log had seen counts as its own.
  const owned = prev ? (prev.added ?? prev.nodes) : [];
  // Another character's log ticks never belong to this one; a respec takes back what's no longer taken.
  // Without the whole tree (the log started mid-way), nothing of this character's comes off.
  const drop = new Set(!sameChar ? owned : complete ? owned.filter((k) => !keys.includes(k)) : []);
  const ticks = state.ticks.filter((t) => !drop.has(t));
  const added = owned.filter((k) => !drop.has(k));
  for (const k of keys) {
    if (ticks.includes(k)) continue;
    ticks.push(k);
    added.push(k);
  }
  const before = sameChar ? prev.nodes : [];
  const game = { name, nodes: complete ? keys : [...new Set([...before, ...keys])], added: [...new Set(added)].filter((k) => ticks.includes(k)) };
  const same =
    sameChar &&
    ticks.length === state.ticks.length &&
    ticks.every((t, i) => t === state.ticks[i]) &&
    game.nodes.join() === prev.nodes.join() &&
    game.added.join() === (prev.added ?? prev.nodes).join();
  return same ? undefined : { ticks, game };
}

/** The class and ascendancy for the loadout, from what the log calls the character. */
export function classOf(logClass: string | undefined | null, ids: TreeIds): { className?: string; ascendancy?: string } {
  if (!logClass) return {};
  const asc = Object.values(ids.ascendancies ?? {}).find(([, name]) => name === logClass);
  return asc ? { className: asc[0], ascendancy: asc[1] } : { className: logClass };
}

/** The `source` of the loadout kept from the game's log. */
export const GAME_SOURCE = "Game log";

/** Makes or refreshes the "From the game" loadout, without changing which loadout is shown. */
export function gameLoadout(state: TreeState, name: string, cls: { className?: string; ascendancy?: string }, nodes: number[], ascNodes: number[]): TreeState {
  const existing = state.loadouts.find((l) => l.source === GAME_SOURCE);
  const change: Partial<Omit<Loadout, "id">> = { name: `In game: ${name}`, nodes, ascNodes, source: GAME_SOURCE, pickedClass: true };
  if (cls.className) change.className = cls.className;
  if (cls.ascendancy) change.ascendancy = cls.ascendancy;
  if (existing) {
    const same = existing.nodes.join() === nodes.join() && existing.ascNodes.join() === ascNodes.join() && existing.name === change.name && (!cls.className || existing.className === cls.className) && (!cls.ascendancy || existing.ascendancy === cls.ascendancy);
    return same ? state : patchLoadout(state, existing.id, change);
  }
  const added = addLoadout(state, change);
  // A player with no tree of their own sees it; otherwise the one they had stays in front.
  const theirs = state.loadouts.find((l) => l.id === state.activeId);
  const keep = theirs && (theirs.nodes.length || theirs.ascNodes.length);
  return keep ? { ...added, activeId: state.activeId, compareId: state.compareId } : added;
}

/** "Act 2", "Act 1 town", "Maps", from the game's area code; undefined for codes we can't name. */
export function areaText(code: string | undefined | null): string | undefined {
  if (!code) return undefined;
  const act = /^G(\d+)_/.exec(code);
  if (act) return `Act ${Number(act[1])}${/town/i.test(code) ? " town" : ""}`;
  if (/^(G_Endgame|Map)/i.test(code)) return "Maps";
  return undefined;
}
