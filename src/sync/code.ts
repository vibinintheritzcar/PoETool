// Stateless device-to-device sync via URL hash (#sync=<base64url JSON>).
// Carries character, league, ascendancy plans, and pobb.in guide link — NEVER the OpenRouter API key.
import { getBuildState, setBuildState } from "../build/store.ts";
import { pobbId } from "../build/pob.ts";
import { codeFromPaste } from "../build/load.ts";
import { getCharacter, isEmpty, updateCharacter, type Character } from "../character/store.ts";
import { getSelectedLeague, setSelectedLeague } from "../data/prices.ts";

const ASC_PLANS_KEY = "ec.ascendancies";

export interface SyncPayload {
  /** Schema version. */
  v: 1;
  /** Character fields. */
  c?: Character;
  /** Selected league name. */
  l?: string;
  /** pobb.in guide URL (if the saved guide came from pobb.in). */
  g?: string;
  /** Allocated ascendancy node IDs by ascendancy name. */
  a?: Record<string, number[]>;
}

function loadAscPlans(): Record<string, number[]> | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem(ASC_PLANS_KEY) ?? "{}") as Record<string, unknown>;
    const out: Record<string, number[]> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (Array.isArray(v) && v.length > 0) out[k] = v.map(Number).filter(Number.isFinite);
    }
    return Object.keys(out).length ? out : undefined;
  } catch {
    return undefined;
  }
}

export function exportSyncPayload(): SyncPayload {
  const payload: SyncPayload = { v: 1 };
  const char = getCharacter();
  if (!isEmpty(char)) payload.c = char;
  const league = getSelectedLeague();
  if (league) payload.l = league;
  const guideSource = getBuildState().guide?.source;
  if (guideSource && /pobb\.in\//i.test(guideSource)) payload.g = guideSource;
  const asc = loadAscPlans();
  if (asc) payload.a = asc;
  return payload;
}

/** UTF-8 safe base64url encoding (works in both browser and Node). */
export function encodeSyncCode(payload: SyncPayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeSyncCode(code: string): SyncPayload | undefined {
  try {
    const pad = code.length % 4 === 0 ? "" : "=".repeat(4 - (code.length % 4));
    const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/") + pad);
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<SyncPayload>;
    if (parsed?.v !== 1 || typeof parsed !== "object") return undefined;
    return parsed as SyncPayload;
  } catch {
    return undefined;
  }
}

export function buildSyncUrl(origin: string, pathname = "/", payload = exportSyncPayload()): string {
  return `${origin}${pathname}#sync=${encodeSyncCode(payload)}`;
}

export function syncCodeFromHash(hash: string): string | undefined {
  const m = /^#\/?sync=([A-Za-z0-9_-]+)$/.exec(hash.trim());
  return m ? m[1] : undefined;
}

/** Equivalent pobb.in URL forms identify the same guide on the Worker. */
function newGuide(link: string | undefined): boolean {
  const id = typeof link === "string" && pobbId(link);
  return !!id && id !== pobbId(getBuildState().guide?.source ?? "");
}

/** Applies a decoded SyncPayload into localStorage. Never touches OpenRouter keys. */
export async function applySyncPayload(payload: SyncPayload): Promise<boolean> {
  let changed = false;
  if (payload.c && typeof payload.c === "object") {
    updateCharacter(payload.c);
    changed = true;
  }
  if (typeof payload.l === "string" && payload.l.trim()) {
    setSelectedLeague(payload.l.trim());
    changed = true;
  }
  if (payload.a && typeof payload.a === "object") {
    try {
      const existing = loadAscPlans() ?? {};
      const merged = { ...existing, ...payload.a };
      localStorage.setItem(ASC_PLANS_KEY, JSON.stringify(merged));
      changed = true;
    } catch {
      // Ignore storage errors in private mode.
    }
  }
  if (payload.g && newGuide(payload.g)) {
    try {
      const { code, source } = await codeFromPaste(payload.g);
      if (!newGuide(payload.g)) return changed;
      setBuildState({ guide: { code, source, added: new Date().toISOString().slice(0, 10) }, stage: undefined, version: undefined, ticks: [], via: undefined, game: undefined });
      changed = true;
    } catch {
      // Guide fetch is best-effort; don't block the rest of the sync.
    }
  }
  return changed;
}

/** On load: reads a #sync=... link and cleans up the address bar. Applies nothing. */
export function readSyncFromHash(): SyncPayload | undefined {
  const code = syncCodeFromHash(window.location.hash);
  if (!code) return undefined;
  window.history.replaceState(null, "", `${window.location.pathname}#/loot`);
  return decodeSyncCode(code);
}

const describeCharacter = (c: Character) =>
  [[c.class, c.ascendancy].filter(Boolean).join(" · "), c.level ? `level ${c.level}` : "", c.name ?? ""].filter(Boolean).join(", ") || "your character";

/**
 * What a sync link would overwrite on this device, in words. Empty when it only fills in what's
 * missing (a fresh phone), so it can be applied without asking.
 */
export function syncWouldReplace(payload: SyncPayload): string[] {
  const out: string[] = [];
  const mine = getCharacter();
  if (payload.c && !isEmpty(mine) && JSON.stringify(mine) !== JSON.stringify({ ...mine, ...payload.c })) {
    out.push(`Your character (${describeCharacter(mine)}) becomes ${describeCharacter(payload.c)}`);
  }
  const guide = getBuildState().guide;
  if (guide && newGuide(payload.g)) out.push("Your Build guide is replaced");
  const league = getSelectedLeague();
  if (payload.l && league && league.trim() !== payload.l.trim()) out.push(`League: ${league} becomes ${payload.l}`);
  const plans = loadAscPlans() ?? {};
  for (const [name, nodes] of Object.entries(payload.a ?? {})) {
    if (plans[name] && JSON.stringify(plans[name]) !== JSON.stringify(nodes)) out.push(`Your ${name} plan is replaced`);
  }
  return out;
}
