// Client for the desktop overlay's loopback bridge (http://127.0.0.1:41937).
// Syncs non-secret game state (character, league, pobb.in guide, ascendancy plans) automatically
// and beams hotkeyed in-game items straight into an open browser tab on a second monitor.
import { codeFromPaste } from "../build/load.ts";
import { getBuildState, setBuildState } from "../build/store.ts";
import { getCharacter, isEmpty, updateCharacter, type Character } from "../character/store.ts";
import { getSelectedLeague, onLeagueChange, setSelectedLeague } from "../data/prices.ts";

export const BRIDGE_URL = "http://127.0.0.1:41937";
const LINK_KEY = "ec.bridge";
export const BRIDGE_LINK_EVENT = "ec-bridge-link";
/** The tray app's "Open the full app" lands here; the page links itself and moves on to Loot. */
export const LINK_HASH = "#link-overlay";

// A browser tab only looks for the overlay once the player links it: reaching 127.0.0.1 from a
// website makes Chrome ask for local network access, which nobody without the overlay should see.
export function isBridgeLinked(): boolean {
  try {
    return localStorage.getItem(LINK_KEY) === "1";
  } catch {
    return false;
  }
}

export function setBridgeLinked(on: boolean) {
  try {
    if (on) localStorage.setItem(LINK_KEY, "1");
    else localStorage.removeItem(LINK_KEY);
  } catch {
    // Private mode: the link lasts only for this page.
  }
  window.dispatchEvent(new CustomEvent(BRIDGE_LINK_EVENT, { detail: on }));
}

/** Links this tab when it was opened from the tray app's link. Returns true if it did. */
export function linkFromHash(): boolean {
  if (window.location.hash !== LINK_HASH) return false;
  history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/loot`);
  setBridgeLinked(true);
  return true;
}
const ASC_PLANS_KEY = "ec.ascendancies";

export interface BridgeState {
  c?: Character;
  l?: string;
  g?: string;
  a?: Record<string, number[]>;
}

interface SyncRecord {
  updatedAt: number;
  state: BridgeState;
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

export function snapshotLocalState(): BridgeState {
  const state: BridgeState = {};
  const c = getCharacter();
  if (!isEmpty(c)) state.c = c;
  const l = getSelectedLeague();
  if (l) state.l = l;
  const src = getBuildState().guide?.source;
  if (src && /pobb\.in\//i.test(src)) state.g = src;
  const a = loadAscPlans();
  if (a) state.a = a;
  return state;
}

async function applyRemoteState(state: BridgeState): Promise<void> {
  if (state.c && typeof state.c === "object") updateCharacter(state.c);
  if (typeof state.l === "string" && state.l.trim() && state.l !== getSelectedLeague()) {
    setSelectedLeague(state.l.trim());
  }
  if (state.a && typeof state.a === "object") {
    try {
      const merged = { ...(loadAscPlans() ?? {}), ...state.a };
      localStorage.setItem(ASC_PLANS_KEY, JSON.stringify(merged));
    } catch {
      // Ignore storage errors.
    }
  }
  if (typeof state.g === "string" && /pobb\.in\//i.test(state.g) && getBuildState().guide?.source !== state.g) {
    try {
      const { code, source } = await codeFromPaste(state.g);
      setBuildState({ guide: { code, source, added: new Date().toISOString().slice(0, 10) }, stage: undefined, ticks: [] });
    } catch {
      // Best-effort guide sync.
    }
  }
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BRIDGE_URL}${path}`, { mode: "cors" });
  if (!res.ok) throw new Error(`bridge ${res.status}`);
  return res.json() as Promise<T>;
}

/**
 * Starts automatic loopback sync when the Windows overlay tray app is running.
 * Backs off to 12s polling when offline so it stays quiet when unused.
 */
export function startBridgeSync(opts: {
  isOverlayWindow?: boolean;
  onStatus?: (connected: boolean) => void;
  onItem?: (text: string) => void;
}): () => void {
  let stopped = false;
  let connected = false;
  let lastSeq = -1;
  let lastUpdatedAt = 0;
  let lastSnapshot = JSON.stringify(snapshotLocalState());
  let timer: number | undefined;
  let applyingRemote = false;

  const setConn = (next: boolean) => {
    if (next !== connected) {
      connected = next;
      opts.onStatus?.(next);
    }
  };

  async function pushLocal() {
    if (stopped || !connected || applyingRemote) return;
    const snap = snapshotLocalState();
    const json = JSON.stringify(snap);
    if (json === lastSnapshot) return;
    lastSnapshot = json;
    const updatedAt = Date.now();
    try {
      const res = await fetch(`${BRIDGE_URL}/state`, {
        method: "POST",
        mode: "cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updatedAt, state: snap } satisfies SyncRecord),
      });
      if (res.ok) {
        const saved = (await res.json()) as SyncRecord;
        lastUpdatedAt = Math.max(lastUpdatedAt, saved.updatedAt);
      }
    } catch {
      setConn(false);
    }
  }

  async function tick() {
    if (stopped) return;
    try {
      const health = await getJson<{ ok: boolean; seq: number; updatedAt: number }>("/health");
      if (!health.ok) throw new Error("not ok");
      const firstConnect = !connected;
      setConn(true);

      // Sync state: pull if bridge has newer state, else push our local state on first connect.
      if (health.updatedAt > lastUpdatedAt) {
        const rec = await getJson<SyncRecord>("/state");
        lastUpdatedAt = rec.updatedAt;
        if (rec.state && Object.keys(rec.state).length > 0) {
          applyingRemote = true;
          try {
            await applyRemoteState(rec.state);
            lastSnapshot = JSON.stringify(snapshotLocalState());
          } finally {
            applyingRemote = false;
          }
        }
      } else if (firstConnect && Object.keys(snapshotLocalState()).length > 0) {
        lastSnapshot = "";
        await pushLocal();
      } else {
        await pushLocal();
      }

      // Beam hotkeyed items into non-overlay browser tabs (the overlay window gets ec-overlay-item directly).
      if (!opts.isOverlayWindow) {
        if (lastSeq === -1) {
          lastSeq = health.seq;
        } else if (health.seq > lastSeq) {
          const item = await getJson<{ seq: number; text?: string }>("/item");
          lastSeq = item.seq;
          if (item.text) opts.onItem?.(item.text);
        }
      }
    } catch {
      setConn(false);
    }
    if (!stopped) {
      timer = window.setTimeout(() => void tick(), connected ? 1500 : 12000);
    }
  }

  const unsubLeague = onLeagueChange(() => void pushLocal());
  const onChar = () => void pushLocal();
  window.addEventListener("ec-character", onChar);
  void tick();

  return () => {
    stopped = true;
    if (timer !== undefined) window.clearTimeout(timer);
    unsubLeague();
    window.removeEventListener("ec-character", onChar);
  };
}
