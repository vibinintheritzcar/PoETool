// Saved passive trees ("loadouts") for the Tree tab, kept in this browser only (localStorage
// `ec.tree`), like the character and the build. The functions that change them are pure, so
// they're easy to test; the hook below reads and writes the real storage.
import { useEffect, useState } from "react";
import { diffStats, type AllocMode, type Attribute, type TreeGraph, type WeaponSet } from "./graph.ts";
import { treeStatLines } from "./jewels.ts";

export interface Loadout {
  id: string;
  name: string;
  className?: string;
  ascendancy?: string;
  /** The player chose the class here; otherwise an empty loadout follows the character's class. */
  pickedClass?: boolean;
  /** Main-tree node ids (the class start isn't stored). */
  nodes: number[];
  /** Ascendancy node ids (the ascendancy's start isn't stored). */
  ascNodes: number[];
  /** Nodes (of `nodes`) taken for one weapon set only: node id -> 1 or 2. */
  sets?: Record<string, WeaponSet>;
  /** What each Attribute node gives: node id -> 1 Strength, 2 Dexterity, 3 Intelligence. */
  attrs?: Record<string, Attribute>;
  /** Jewels in sockets: socket node id -> the jewel's text (Ctrl+C, or PoB's item text when `pob`). */
  jewels?: Record<string, Jewel>;
  /** Where it came from: a pobb.in link, "Build tab guide"… */
  source?: string;
  updated: string;
}

export interface Jewel {
  text: string;
  /** Path of Building's item format (imported), not the game's Ctrl+C text. */
  pob?: boolean;
}

export interface TreeState {
  loadouts: Loadout[];
  activeId?: string;
  /** The loadout to compare the active one against. */
  compareId?: string;
  /** Passive points from quests the player has (0-24). Each weapon set gets as many. */
  questPoints: number;
  /** Where clicks put new passives: the main tree or a weapon set. */
  mode?: AllocMode;
  /** What new Attribute nodes give (until changed on the node). */
  attrPick?: Attribute;
  /** Which patch's tree to show ("0_5"); unset means the newest. */
  treeVersion?: string;
  /** Campaign bonuses the player has ticked off (ids from the wiki's list of quest rewards). */
  campaign?: string[];
}

export const TREE_KEY = "ec.tree";
const KEY = TREE_KEY;
const EVENT = "ec-tree";
const QUEST_POINTS = 24;

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

const ids = (v: unknown): number[] => (Array.isArray(v) ? [...new Set(v.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : []);
/** { "123": 1 } maps of node id -> a small number, keeping only allowed values. */
function idMap<T extends number>(v: unknown, allowed: readonly T[], keep?: readonly number[]): Record<string, T> | undefined {
  if (!v || typeof v !== "object") return undefined;
  const out: Record<string, T> = {};
  for (const [k, val] of Object.entries(v)) {
    const id = Number(k);
    if (!Number.isInteger(id) || id <= 0 || !allowed.includes(val as T)) continue;
    if (keep && !keep.includes(id)) continue;
    out[id] = val as T;
  }
  return Object.keys(out).length ? out : undefined;
}

function jewelMap(v: unknown): Record<string, Jewel> | undefined {
  if (!v || typeof v !== "object") return undefined;
  const out: Record<string, Jewel> = {};
  for (const [k, val] of Object.entries(v)) {
    const id = Number(k);
    const j = val as Partial<Jewel> | null;
    if (!Number.isInteger(id) || id <= 0 || !j || typeof j.text !== "string" || !j.text.trim()) continue;
    out[id] = { text: j.text.slice(0, 6000), ...(j.pob ? { pob: true } : {}) };
  }
  return Object.keys(out).length ? out : undefined;
}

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
    const nodes = ids(l.nodes);
    loadouts.push({
      id,
      name: text(l.name) ?? "Loadout",
      className: text(l.className),
      ascendancy: text(l.ascendancy),
      ...(l.pickedClass === true ? { pickedClass: true } : {}),
      nodes,
      ascNodes: ids(l.ascNodes),
      sets: idMap(l.sets, [1, 2] as const, nodes),
      attrs: idMap(l.attrs, [1, 2, 3] as const),
      jewels: jewelMap(l.jewels),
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
    ...(raw.mode === 1 || raw.mode === 2 ? { mode: raw.mode } : {}),
    ...(raw.attrPick === 1 || raw.attrPick === 2 || raw.attrPick === 3 ? { attrPick: raw.attrPick } : {}),
    ...(Array.isArray(raw.campaign) ? { campaign: [...new Set(raw.campaign.filter((v: unknown): v is string => typeof v === "string" && v.length < 120))].slice(0, 200) } : {}),
    ...(typeof raw.treeVersion === "string" && /^\d+_\d+$/.test(raw.treeVersion) ? { treeVersion: raw.treeVersion } : {}),
  };
}

export function writeTreeState(state: TreeState, storage: Storage | undefined = globalThis.localStorage) {
  try {
    if (!storage) return false;
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    // Full or private mode: the tree still works for this visit.
    return false;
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

/**
 * An empty loadout that the player hasn't set a class on follows the character: a new Warrior
 * starts in the Warrior's corner, not wherever the loadout was made. Loadouts with passives stay.
 */
export function followCharacter(state: TreeState, character: { className?: string; ascendancy?: string }): TreeState {
  const l = activeLoadout(state);
  if (!l || !character.className || l.pickedClass || l.nodes.length || l.ascNodes.length) return state;
  if (l.className === character.className && (l.ascendancy ?? undefined) === (character.ascendancy ?? undefined)) return state;
  if (l.className === character.className && !character.ascendancy) return state;
  return patchLoadout(state, l.id, { className: character.className, ascendancy: character.ascendancy });
}

/** The `source` of loadouts the Build tab makes from the guide. */
export const GUIDE_SOURCE = "Build tab guide";

/**
 * Shows a guide stage on the tree: the stage becomes (or refreshes) a guide loadout, compared with
 * the player's own tree, so "only in the guide" is what's left to take. Makes "My tree" from the
 * character's class when the player has no tree of their own yet.
 */
export function showGuideStage(
  state: TreeState,
  stage: Omit<Loadout, "id" | "updated">,
  character: { className?: string; ascendancy?: string },
): TreeState {
  const guide = { ...stage, source: GUIDE_SOURCE };
  let s = state;
  // One guide loadout: the Tree tab's level slider renames it as it moves.
  const existing = s.loadouts.find((l) => l.source === GUIDE_SOURCE);
  let guideId: string;
  if (existing) {
    s = patchLoadout(s, existing.id, guide);
    guideId = existing.id;
  } else {
    s = addLoadout(s, guide);
    guideId = s.activeId!;
  }
  const own = (l: Loadout) => l.source !== GUIDE_SOURCE;
  // The tree the game's log keeps (D22) is the player's real one: compare the guide with it.
  let mine = s.loadouts.find((l) => l.source === "Game log") ?? s.loadouts.find((l) => l.id === state.activeId && own(l)) ?? s.loadouts.find(own);
  if (!mine) {
    s = addLoadout(s, { name: "My tree", className: character.className ?? guide.className, ascendancy: character.ascendancy ?? guide.ascendancy });
    mine = activeLoadout(s)!;
  }
  return { ...s, activeId: mine.id, compareId: guideId };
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
    sets: idMap(init.sets, [1, 2] as const, ids(init.nodes)),
    attrs: idMap(init.attrs, [1, 2, 3] as const),
    jewels: jewelMap(init.jewels),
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
  const copy: Loadout = { ...from, id: newId(), name: uniqueName(state, `${from.name} copy`), nodes: [...from.nodes], ascNodes: [...from.ascNodes], sets: from.sets && { ...from.sets }, attrs: from.attrs && { ...from.attrs }, jewels: from.jewels && { ...from.jewels }, updated: new Date().toISOString() };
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
            ...("sets" in change || change.nodes ? { sets: idMap("sets" in change ? change.sets : l.sets, [1, 2] as const, change.nodes ? ids(change.nodes) : l.nodes) } : {}),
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

/** A loadout's maps as Maps keyed by number, for the graph functions. */
export function setsOf(l: Pick<Loadout, "sets"> | undefined): Map<number, WeaponSet> {
  return new Map(Object.entries(l?.sets ?? {}).map(([k, v]) => [Number(k), v]));
}

export function attrsOf(l: Pick<Loadout, "attrs"> | undefined): Map<number, Attribute> {
  return new Map(Object.entries(l?.attrs ?? {}).map(([k, v]) => [Number(k), v]));
}

/** Compare shared passives independently from the bonuses that apply to each weapon set. */
export function compareLoadoutStats(graph: TreeGraph, a: Loadout, b: Loadout) {
  const setsA = setsOf(a);
  const setsB = setsOf(b);
  const attrsA = attrsOf(a);
  const attrsB = attrsOf(b);
  // Jewels count on the main tree (their own mods) and wherever their radius reaches.
  const lines = (l: Loadout, sets: Map<number, WeaponSet>, attrs: Map<number, Attribute>, mode: AllocMode) =>
    treeStatLines(graph, l.nodes.filter((id) => (sets.get(id) ?? 0) === mode), { attrs, jewels: l.jewels, allocated: l.nodes, own: mode === 0 }).lines;
  return ([0, 1, 2] as const).map((mode) => ({
    mode,
    stats: diffStats(lines(a, setsA, attrsA, mode), lines(b, setsB, attrsB, mode)),
  })).filter(({ stats }) => stats.length > 0);
}

/** Map -> the stored { "id": value } shape (undefined when empty). */
export function toRecord<T>(m: ReadonlyMap<number, T>): Record<string, T> | undefined {
  return m.size ? Object.fromEntries([...m].map(([k, v]) => [String(k), v])) : undefined;
}

// ---- The real storage, shared by every component and the chat ----

export function getTreeState(): TreeState {
  return readTreeState();
}

export function updateTreeState(change: (s: TreeState) => TreeState, requireStorage = false): TreeState {
  const next = change(readTreeState());
  if (!writeTreeState(next) && requireStorage) throw new Error("Couldn't save the loadouts. Check that this browser allows local storage and has room.");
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
