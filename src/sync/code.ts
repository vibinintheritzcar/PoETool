// Stateless device-to-device sync via URL hash (#sync=<base64url JSON>).
// Carries character, league, ascendancy plans, and pobb.in guide link — NEVER the OpenRouter API key.
import { getBuildState, setBuildState } from "../build/store.ts";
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
  if (typeof payload.g === "string" && /pobb\.in\//i.test(payload.g)) {
    try {
      const { code, source } = await codeFromPaste(payload.g);
      setBuildState({ guide: { code, source, added: new Date().toISOString().slice(0, 10) }, stage: undefined, ticks: [] });
      changed = true;
    } catch {
      // Guide fetch is best-effort; don't block the rest of the sync.
    }
  }
  return changed;
}

/** On load: if the URL hash carries #sync=..., apply it and clean up the address bar. */
export async function applySyncFromHash(): Promise<boolean> {
  const code = syncCodeFromHash(window.location.hash);
  if (!code) return false;
  window.history.replaceState(null, "", `${window.location.pathname}#/loot`);
  const payload = decodeSyncCode(code);
  if (!payload) return false;
  return applySyncPayload(payload);
}
