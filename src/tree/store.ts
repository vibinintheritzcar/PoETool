// Saved passive trees ("loadouts") for the Tree tab, kept in this browser only (localStorage
// `ec.tree`), like the character and the build. The functions that change them are pure, so
// they're easy to test; the hook below reads and writes the real storage.
import { useEffect, useState } from "react";

export interface Loadout {
  id: string;
  name: string;
  className?: string;
  ascendancy?: string;
  /** Main-tree node ids (the class start isn't stored). */
  nodes: number[];
  /** Ascendancy node ids (the ascendancy's start isn't stored). */
  ascNodes: number[];
  /** Where it came from: a pobb.in link, "Build tab guide"… */
  source?: string;
  updated: string;
}

export interface TreeState {
  loadouts: Loadout[];
  activeId?: string;
  /** The loadout to compare the active one against. */
  compareId?: string;
  /** Passive points from quests the player has (0-24). */
  questPoints: number;
}

const KEY = "ec.tree";
const EVENT = "ec-tree";
const QUEST_POINTS = 24;

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

const ids = (v: unknown): number[] => (Array.isArray(v) ? [...new Set(v.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : []);
const text = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, 80) : undefined);

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Reads saved loadouts, dropping anything malformed. */
export function readTreeState(storage: Storage | undefined = globalThis.localStorage): TreeState {
  let raw: Partial<TreeState> = {};
  try {
    raw = JSON.parse(storage?.getItem(KEY) ?? "{}") as Partial<TreeState>;
  } catch {
    raw = {};
  }
  const seen = new Set<string>();
  const loadouts: Loadout[] = [];
  for (const l of Array.isArray(raw.loadouts) ? raw.loadouts : []) {
    if (!l || typeof l !== "object") continue;
    const id = text(l.id) ?? newId();
    if (seen.has(id)) continue;
    seen.add(id);
    loadouts.push({
      id,
      name: text(l.name) ?? "Loadout",
      className: text(l.className),
      ascendancy: text(l.ascendancy),
      nodes: ids(l.nodes),
      ascNodes: ids(l.ascNodes),
      source: typeof l.source === "string" ? l.source.slice(0, 200) : undefined,
      updated: typeof l.updated === "string" ? l.updated : new Date(0).toISOString(),
    });
  }
  const has = (id: unknown) => typeof id === "string" && loadouts.some((l) => l.id === id);
  const q = Number(raw.questPoints);
  const activeId = has(raw.activeId) ? raw.activeId : loadouts[0]?.id;
  return {
    loadouts,
    activeId,
    compareId: has(raw.compareId) && raw.compareId !== activeId ? raw.compareId : undefined,
    questPoints: Number.isFinite(q) ? Math.min(Math.max(Math.round(q), 0), QUEST_POINTS) : QUEST_POINTS,
  };
}

export function writeTreeState(state: TreeState, storage: Storage | undefined = globalThis.localStorage) {
  try {
    storage?.setItem(KEY, JSON.stringify(state));
  } catch {
    // Full or private mode: the tree still works for this visit.
  }
}

/** "Loadout" -> "Loadout 2" when the name is taken. */
export function uniqueName(state: TreeState, wanted: string, exceptId?: string): string {
  const base = wanted.trim().slice(0, 60) || "Loadout";
  const taken = new Set(state.loadouts.filter((l) => l.id !== exceptId).map((l) => l.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
}

export function activeLoadout(state: TreeState): Loadout | undefined {
  return state.loadouts.find((l) => l.id === state.activeId) ?? state.loadouts[0];
}

export function compareLoadout(state: TreeState): Loadout | undefined {
  return state.compareId && state.compareId !== state.activeId ? state.loadouts.find((l) => l.id === state.compareId) : undefined;
}

/** Adds a loadout and makes it the active one. */
export function addLoadout(state: TreeState, init: Partial<Omit<Loadout, "id" | "updated">> = {}): TreeState {
  const l: Loadout = {
    id: newId(),
    name: uniqueName(state, init.name ?? "Loadout"),
    className: init.className,
    ascendancy: init.ascendancy,
    nodes: ids(init.nodes),
    ascNodes: ids(init.ascNodes),
    source: init.source,
    updated: new Date().toISOString(),
  };
  return { ...state, loadouts: [...state.loadouts, l], activeId: l.id, compareId: state.compareId === l.id ? undefined : state.compareId };
}

export function renameLoadout(state: TreeState, id: string, name: string): TreeState {
  return patchLoadout(state, id, { name: uniqueName(state, name, id) });
}

/** A copy next to the original, made active. */
export function duplicateLoadout(state: TreeState, id: string): TreeState {
  const from = state.loadouts.find((l) => l.id === id);
  if (!from) return state;
  const copy: Loadout = { ...from, id: newId(), name: uniqueName(state, `${from.name} copy`), nodes: [...from.nodes], ascNodes: [...from.ascNodes], updated: new Date().toISOString() };
  const at = state.loadouts.indexOf(from) + 1;
  return { ...state, loadouts: [...state.loadouts.slice(0, at), copy, ...state.loadouts.slice(at)], activeId: copy.id };
}

/** Removes a loadout; the next one (or the one before) becomes active. */
export function deleteLoadout(state: TreeState, id: string): TreeState {
  const at = state.loadouts.findIndex((l) => l.id === id);
  if (at < 0) return state;
  const loadouts = state.loadouts.filter((l) => l.id !== id);
  const activeId = state.activeId === id ? (loadouts[at] ?? loadouts[at - 1])?.id : state.activeId;
  const compareId = state.compareId === id || state.compareId === activeId ? undefined : state.compareId;
  return { ...state, loadouts, activeId, compareId };
}

export function patchLoadout(state: TreeState, id: string, change: Partial<Omit<Loadout, "id">>): TreeState {
  return {
    ...state,
    loadouts: state.loadouts.map((l) =>
      l.id === id
        ? {
            ...l,
            ...change,
            ...(change.nodes ? { nodes: ids(change.nodes) } : {}),
            ...(change.ascNodes ? { ascNodes: ids(change.ascNodes) } : {}),
            updated: new Date().toISOString(),
          }
        : l,
    ),
  };
}

export function selectLoadout(state: TreeState, id: string): TreeState {
  if (!state.loadouts.some((l) => l.id === id)) return state;
  return { ...state, activeId: id, compareId: state.compareId === id ? undefined : state.compareId };
}

export function setCompare(state: TreeState, id: string | undefined): TreeState {
  return { ...state, compareId: id && id !== state.activeId && state.loadouts.some((l) => l.id === id) ? id : undefined };
}

// ---- The real storage, shared by every component and the chat ----

export function getTreeState(): TreeState {
  return readTreeState();
}

export function updateTreeState(change: (s: TreeState) => TreeState): TreeState {
  const next = change(readTreeState());
  writeTreeState(next);
  window.dispatchEvent(new Event(EVENT));
  return next;
}

export function useTreeState(): TreeState {
  const [state, setState] = useState(getTreeState);
  useEffect(() => {
    const update = () => setState(getTreeState());
    window.addEventListener(EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return state;
}
