// The player's ascendancy plans (allocated node ids per ascendancy) in localStorage. One reader and
// writer for the Ascendancies tab, device sync links and the overlay bridge, so a change from any
// of them reaches an open Ascendancies tab (PLANS_EVENT) instead of being saved over later.

export const PLANS_KEY = "ec.ascendancies";
/** The saved plans changed (here or synced from another window). */
export const PLANS_EVENT = "ec-ascendancies";

export type AscPlans = Record<string, number[]>;

export function loadPlans(): AscPlans {
  try {
    const raw = JSON.parse(localStorage.getItem(PLANS_KEY) ?? "{}") as unknown;
    const out: AscPlans = {};
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
    for (const [k, v] of Object.entries(raw)) {
      if (Array.isArray(v)) out[k] = v.map(Number).filter(Number.isFinite);
    }
    return out;
  } catch {
    return {};
  }
}

/** Saves the plans (none: removes the key) and tells listeners, if anything changed. */
export function savePlans(plans: AscPlans | undefined) {
  const kept = Object.fromEntries(Object.entries(plans ?? {}).filter(([, v]) => v.length > 0));
  const json = Object.keys(kept).length ? JSON.stringify(kept) : undefined;
  try {
    if ((localStorage.getItem(PLANS_KEY) ?? undefined) === json) return;
    if (json) localStorage.setItem(PLANS_KEY, json);
    else localStorage.removeItem(PLANS_KEY);
  } catch {
    return; // Storage errors in private mode.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PLANS_EVENT));
}

/** Changes the saved plans from what's saved now, not from a copy that may be out of date. */
export function updatePlans(change: (plans: AscPlans) => AscPlans): AscPlans {
  const next = change(loadPlans());
  savePlans(next);
  return next;
}
