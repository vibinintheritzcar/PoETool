// Client for the desktop overlay's loopback bridge (http://127.0.0.1:41937).
// Syncs non-secret state (character, league, build guide, tree loadouts, ascendancy plans, chat)
// between the overlay's windows and a linked browser tab, field by field (merge.ts), and beams
// hotkeyed in-game items straight into an open browser tab on a second monitor.
import { CHAT_SAVED_EVENT, CHAT_STORE, CHAT_SYNC_EVENT, mergeChats, type ChatEntry } from "../ai/chatStore.ts";
import { codeFromPaste } from "../build/load.ts";
import { getBuildState, replaceBuildState, setBuildState, type BuildState } from "../build/store.ts";
import { clearCharacter, getCharacter, isEmpty, updateCharacter, type Character } from "../character/store.ts";
import { getSelectedLeague, onLeagueChange, setSelectedLeague } from "../data/prices.ts";
import { getTreeState, readTreeState, TREE_KEY, updateTreeState, type TreeState } from "../tree/store.ts";
import { loadPlans, PLANS_EVENT, savePlans, type AscPlans } from "../ascendancies/plans.ts";
import { fingerprint, mergeChatField, mergeStamped, stampLocal, unionLoadouts, type Fields, type Tracked } from "./merge.ts";

/**
 * The overlay's loopback bridge. A development overlay on another port (EC_BRIDGE_PORT) tells its
 * windows the port; a browser tab can be pointed at it with localStorage "ec.bridge.port".
 */
export const BRIDGE_URL = `http://127.0.0.1:${bridgePort()}`;

function bridgePort(): number {
  const given = (globalThis as { __ecBridgePort?: unknown }).__ecBridgePort;
  let stored: string | null = null;
  try {
    stored = globalThis.localStorage?.getItem("ec.bridge.port") ?? null;
  } catch {
    // Private mode.
  }
  const port = Number(given ?? stored);
  return Number.isInteger(port) && port > 1024 && port < 65536 ? port : 41937;
}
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
const TRACK_KEY = "ec.bridge.fields";
/** Chats bigger than this go without their cards (tooltips, prices), text only. */
const CHAT_CARDS_MAX = 250_000;

/** What the bridge carries. Never the OpenRouter key: each window connects on its own. */
export interface BridgeState {
  /** Character. */
  c?: Character;
  /** League for prices. */
  l?: string;
  /** The guide's pobb.in link (older pages read this; newer ones use `b`). */
  g?: string;
  /** Ascendancy plans. */
  a?: Record<string, number[]>;
  /** The Build tab: guide code, own PoB, stage, ticks. */
  b?: BuildState;
  /** The Tree tab's loadouts. */
  t?: TreeState;
  /** The chat, newest last. Screenshots are never kept, and cards go when it's big. */
  h?: unknown[];
  /** When each field last changed (see merge.ts). */
  ts?: Record<string, number>;
}

interface SyncRecord {
  updatedAt: number;
  state: BridgeState;
}

function loadAscPlans(): AscPlans | undefined {
  const plans = Object.fromEntries(Object.entries(loadPlans()).filter(([, v]) => v.length > 0));
  return Object.keys(plans).length ? plans : undefined;
}

function fullChat(): ChatEntry[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(CHAT_STORE) ?? "[]");
    return Array.isArray(saved) ? saved.filter((e): e is ChatEntry => !!e && typeof e === "object" && typeof e.text === "string") : [];
  } catch {
    return [];
  }
}

function loadChat(): unknown[] | undefined {
  try {
    const entries = JSON.parse(localStorage.getItem(CHAT_STORE) ?? "[]") as unknown;
    if (!Array.isArray(entries) || entries.length === 0) return undefined;
    if (JSON.stringify(entries).length <= CHAT_CARDS_MAX) return entries;
    return entries.map((e) => {
      if (!e || typeof e !== "object") return e;
      const { cards: _cards, ...rest } = e as Record<string, unknown>;
      return rest;
    });
  } catch {
    return undefined;
  }
}

/** This window's state as the bridge carries it. Empty parts are left out. */
export function snapshotLocalState(): BridgeState {
  const state: BridgeState = {};
  const c = getCharacter();
  if (!isEmpty(c)) state.c = c;
  const l = getSelectedLeague();
  if (l) state.l = l;
  const build = getBuildState();
  const src = build.guide?.source;
  if (src && /pobb\.in\//i.test(src)) state.g = src;
  if (build.guide || build.own || build.ticks.length || build.stage !== undefined) state.b = build;
  const a = loadAscPlans();
  if (a) state.a = a;
  const tree = getTreeState();
  if (tree.loadouts.length) state.t = tree;
  const h = loadChat();
  if (h) state.h = h;
  return state;
}

function readTracked(): Tracked | undefined {
  try {
    const t = JSON.parse(localStorage.getItem(TRACK_KEY) ?? "null") as Tracked | null;
    return t && typeof t === "object" && t.hash && t.ts ? t : undefined;
  } catch {
    return undefined;
  }
}

function writeTracked(t: Tracked) {
  try {
    localStorage.setItem(TRACK_KEY, JSON.stringify(t));
  } catch {
    // Private mode: fields count as new again next visit, and the bridge's win.
  }
}

/** Takes one field from the bridge into this window (`undefined` clears it). */
export async function applyField(key: string, value: unknown, remote: BridgeState, firstJoin: boolean): Promise<void> {
  switch (key) {
    case "c":
      if (value && typeof value === "object") {
        clearCharacter();
        updateCharacter(value as Character);
      } else clearCharacter();
      return;
    case "l": {
      // Cleared in the other window: back to the default league here too.
      const league = typeof value === "string" && value.trim() ? value.trim() : undefined;
      if (league !== getSelectedLeague()) setSelectedLeague(league);
      return;
    }
    case "a":
      savePlans(value && typeof value === "object" && !Array.isArray(value) ? (value as AscPlans) : undefined);
      return;
    case "b":
      replaceBuildState(value && typeof value === "object" ? (value as BuildState) : { ticks: [] });
      return;
    case "g":
      // Only from an older page that doesn't send the whole build.
      if (!remote.b && typeof value === "string" && /pobb\.in\//i.test(value) && getBuildState().guide?.source !== value) {
        try {
          const { code, source } = await codeFromPaste(value);
          setBuildState({ guide: { code, source, added: new Date().toISOString().slice(0, 10) }, stage: undefined, version: undefined, ticks: [] });
        } catch {
          // Best-effort guide sync.
        }
      }
      return;
    case "t": {
      const incoming = readTreeState(memoryStorage(TREE_KEY, value ?? {}));
      // Joining for the first time: keep this window's own loadouts as well.
      updateTreeState((mine) => (firstJoin && mine.loadouts.length ? unionLoadouts(incoming, mine) : incoming));
      return;
    }
    case "h":
      try {
        // Merged with the full local chat, so this window's own messages keep their cards.
        if (Array.isArray(value)) localStorage.setItem(CHAT_STORE, JSON.stringify(mergeChats(fullChat(), value as ChatEntry[])));
        else localStorage.removeItem(CHAT_STORE);
      } catch {
        // Ignore storage errors.
      }
      window.dispatchEvent(new Event(CHAT_SYNC_EVENT));
      return;
  }
}

/** A read-only Storage holding one value, so the tree's own reader can check what arrived. */
function memoryStorage(key: string, value: unknown): Storage {
  const json = JSON.stringify(value);
  return { getItem: (k: string) => (k === key ? json : null) } as Storage;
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
  let remote: SyncRecord | undefined;
  let timer: number | undefined;
  let running = false;

  const setConn = (next: boolean) => {
    if (next !== connected) {
      connected = next;
      opts.onStatus?.(next);
    }
  };

  /** Stamps this window's fields, merges them with the bridge's, takes and sends what's newer. */
  async function sync(bridgeUpdatedAt: number) {
    const before = readTracked();
    const firstJoin = !before;
    const { stamped, tracked } = stampLocal(snapshotLocalState() as Fields, before, Date.now());
    writeTracked(tracked);
    if (!remote || bridgeUpdatedAt !== remote.updatedAt) remote = await getJson<SyncRecord>("/state");
    const { ts: remoteTs, ...remoteFields } = remote.state ?? {};
    // Chats are merged message by message, so two windows answering at once both keep their replies.
    const { merged, take, push } = mergeChatField(mergeStamped(stamped, { state: remoteFields as Fields, ts: remoteTs ?? {} }), stamped.state.h, remoteFields.h, Date.now());

    if (take.length) {
      for (const key of take) await applyField(key, merged.state[key], remoteFields as BridgeState, firstJoin);
      // What was taken counts as this window's state now, with the bridge's times.
      const after = stampLocal(snapshotLocalState() as Fields, tracked, Date.now()).tracked;
      for (const key of take) after.ts[key] = merged.ts[key] ?? 0;
      writeTracked(after);
    }
    // A first join that kept its own loadouts as well sends the union back.
    const unioned = firstJoin && take.includes("t") && (stamped.state.t as TreeState | undefined)?.loadouts.length;
    if (push || unioned) {
      const state = { ...merged.state } as BridgeState;
      const ts = { ...merged.ts };
      if (unioned) {
        state.t = getTreeState();
        ts.t = Date.now();
        const t = readTracked();
        if (t) writeTracked({ hash: { ...t.hash, t: fingerprint(state.t) }, ts: { ...t.ts, t: ts.t } });
      }
      const record: SyncRecord = { updatedAt: Math.max(Date.now(), remote.updatedAt + 1), state: { ...state, ts } };
      const res = await fetch(`${BRIDGE_URL}/state`, {
        method: "POST",
        mode: "cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record),
      });
      if (!res.ok) throw new Error(`bridge ${res.status}`);
      remote = (await res.json()) as SyncRecord;
    }
  }

  async function tick() {
    if (stopped || running) return;
    running = true;
    try {
      const health = await getJson<{ ok: boolean; seq: number; updatedAt: number }>("/health");
      if (!health.ok) throw new Error("not ok");
      setConn(true);
      await sync(health.updatedAt);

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
    } finally {
      running = false;
    }
    if (!stopped) {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void tick(), connected ? 1500 : 12000);
    }
  }

  // Send a change straight away rather than at the next tick.
  const soon = () => {
    if (!connected || stopped) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void tick(), 150);
  };
  const unsubLeague = onLeagueChange(soon);
  const changeEvents = ["ec-character", "ec-build", "ec-tree", PLANS_EVENT, CHAT_SAVED_EVENT];
  for (const e of changeEvents) window.addEventListener(e, soon);
  void tick();

  return () => {
    stopped = true;
    if (timer !== undefined) window.clearTimeout(timer);
    unsubLeague();
    for (const e of changeEvents) window.removeEventListener(e, soon);
  };
}
