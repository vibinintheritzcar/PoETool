// The guide a player follows, their own PoB (optional) and what they've ticked off, kept in this
// browser only (localStorage), like the character.
import { useEffect, useState } from "react";

export interface BuildState {
  /** The guide's PoB code, and where it came from (a pobb.in link) if anywhere. */
  guide?: { code: string; source?: string; added: string };
  /** The player's own PoB code, to compare against. */
  own?: { code: string; added: string };
  /** Stage the player picked by hand (an index into all the guide's stages); otherwise it follows their level. */
  stage?: number;
  /** The guide version the player picked, for guides that offer alternatives; otherwise the guide's default. */
  version?: string;
  /** Gem names and node ids ticked off by hand, for players without their own PoB. */
  ticks: string[];
  /** For a ticked passive: the ticks that tick added on the way to it, so unticking takes them back. */
  via?: Record<string, string[]>;
  /**
   * What the game's log saw (D22), for which character: `nodes` every passive it saw, `added` the
   * ticks it put in `ticks` itself, the only ones a respec or a character switch takes back.
   */
  game?: { name: string; nodes: string[]; added?: string[] };
}

const KEY = "ec.build";
const EVENT = "ec-build";

export function getBuildState(): BuildState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<BuildState>;
    return { ...s, ticks: Array.isArray(s.ticks) ? s.ticks : [] };
  } catch {
    return { ticks: [] };
  }
}

export function setBuildState(change: Partial<BuildState>) {
  const next = { ...getBuildState(), ...change };
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EVENT));
}

/** Replaces the whole build state (the overlay bridge, taking another window's build). */
export function replaceBuildState(state: BuildState) {
  localStorage.setItem(KEY, JSON.stringify({ ...state, ticks: Array.isArray(state.ticks) ? state.ticks : [] }));
  window.dispatchEvent(new Event(EVENT));
}

/** Ticks the player makes by hand are theirs: the game's log no longer takes them back. */
function handOwned(game: BuildState["game"], keys: string[]): BuildState["game"] {
  if (!game) return game;
  const added = (game.added ?? game.nodes).filter((k) => !keys.includes(k));
  return { ...game, added };
}

export function toggleTick(key: string) {
  const s = getBuildState();
  const ticks = new Set(s.ticks);
  if (ticks.has(key)) {
    ticks.delete(key);
    setBuildState({ ticks: [...ticks] });
  } else {
    ticks.add(key);
    setBuildState({ ticks: [...ticks], game: handOwned(s.game, [key]) });
  }
}

/** Ticks a passive and the points on the way to it; remembers which were new, for unticking. */
export function tickPassive(id: number, path: number[]) {
  const s = getBuildState();
  const had = new Set(s.ticks);
  const keys = [...new Set([...path, id])].map((n) => `node:${n}`);
  const added = keys.filter((k) => !had.has(k));
  setBuildState({ ticks: [...s.ticks, ...added], via: { ...s.via, [`node:${id}`]: added }, game: handOwned(s.game, added) });
}

/** Unticks a passive and the points its tick added (not ones another tick still needs). */
export function untickPassive(id: number) {
  const s = getBuildState();
  const key = `node:${id}`;
  const via = { ...s.via };
  const added = via[key] ?? [key];
  delete via[key];
  const kept = new Set(Object.values(via).flat());
  const drop = new Set([key, ...added.filter((k) => !kept.has(k))]);
  setBuildState({ ticks: s.ticks.filter((t) => !drop.has(t)), via });
}

/** Unticks every passive, keeping gem ticks. */
export function untickAllPassives() {
  const s = getBuildState();
  setBuildState({ ticks: s.ticks.filter((t) => !t.startsWith("node:")), via: undefined });
}

export function useBuildState(): BuildState {
  const [state, setState] = useState(getBuildState);
  useEffect(() => {
    const update = () => setState(getBuildState());
    window.addEventListener(EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return state;
}
