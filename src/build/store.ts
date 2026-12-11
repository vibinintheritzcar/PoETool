// The guide a player follows, their own PoB (optional) and what they've ticked off, kept in this
// browser only (localStorage), like the character.
import { useEffect, useState } from "react";

export interface BuildState {
  /** The guide's PoB code, and where it came from (a pobb.in link) if anywhere. */
  guide?: { code: string; source?: string; added: string };
  /** The player's own PoB code, to compare against. */
  own?: { code: string; added: string };
  /** Stage the player picked by hand; otherwise it follows their level. */
  stage?: number;
  /** Gem names and node ids ticked off by hand, for players without their own PoB. */
  ticks: string[];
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

export function toggleTick(key: string) {
  const ticks = new Set(getBuildState().ticks);
  if (ticks.has(key)) ticks.delete(key);
  else ticks.add(key);
  setBuildState({ ticks: [...ticks] });
}

/** Ticks several at once (a passive and the small ones on the way to it). */
export function addTicks(keys: string[]) {
  setBuildState({ ticks: [...new Set([...getBuildState().ticks, ...keys])] });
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
