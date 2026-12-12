// How the overlay bridge's shared state and this window's state are merged, field by field.
//
// Each part (character, build, tree, chat…) carries the time it last changed in the window that
// changed it. The newer one wins, so a tab that was closed for a week doesn't overwrite the tree
// you just edited in the companion, and the companion's chat doesn't wipe a tab's character.
// Pure functions, so they can be tested without a browser.

import { mergeChats, sameChat, type ChatEntry } from "../ai/chatStore.ts";

export type Fields = Record<string, unknown>;

/** A state and, per field, when it last changed (ms; 0 never, 1 before tracking began). */
export interface Stamped {
  state: Fields;
  ts: Record<string, number>;
}

/** What this window remembers about its own fields between visits (localStorage). */
export interface Tracked {
  hash: Record<string, string>;
  ts: Record<string, number>;
}

/** A field this window had before it started tracking: older than anything stamped. */
export const UNTRACKED = 1;

/** A short fingerprint of a value (FNV-1a over its JSON, plus the length). */
export function fingerprint(value: unknown): string {
  const json = JSON.stringify(value) ?? "";
  let h = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    h ^= json.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${(h >>> 0).toString(36)}.${json.length}`;
}

/**
 * Stamps this window's current fields: a field that changed since the last look (appeared,
 * changed or went away) gets `now`; fields on the first observation get UNTRACKED.
 */
export function stampLocal(state: Fields, before: Tracked | undefined, now: number): { stamped: Stamped; tracked: Tracked } {
  const hash: Record<string, string> = {};
  const ts: Record<string, number> = {};
  const keys = new Set([...Object.keys(state), ...Object.keys(before?.hash ?? {})]);
  for (const k of keys) {
    const present = k in state && state[k] !== undefined;
    const h = present ? fingerprint(state[k]) : "";
    const old = before?.hash[k];
    // A field that appeared after tracking began is a real edit; an absent one never seen is no deletion.
    if (old === undefined) ts[k] = !present ? 0 : before ? now : UNTRACKED;
    else ts[k] = old === h ? (before?.ts[k] ?? 0) : now;
    if (present || old !== undefined) hash[k] = h;
  }
  return { stamped: { state: pick(state), ts }, tracked: { hash, ts } };
}

function pick(state: Fields): Fields {
  const out: Fields = {};
  for (const [k, v] of Object.entries(state)) if (v !== undefined) out[k] = v;
  return out;
}

export interface MergeResult {
  /** The state both should hold now. */
  merged: Stamped;
  /** Fields this window must take from the bridge (absent in `merged.state` means clear it). */
  take: string[];
  /** This window has newer fields: send `merged` to the bridge. */
  push: boolean;
}

/** Merges this window's fields with the bridge's: per field, the newer one wins; ties keep the bridge's. */
export function mergeStamped(local: Stamped, remote: Stamped): MergeResult {
  const state: Fields = {};
  const ts: Record<string, number> = {};
  const take: string[] = [];
  let push = false;
  const keys = new Set([...Object.keys(local.state), ...Object.keys(local.ts), ...Object.keys(remote.state), ...Object.keys(remote.ts)]);
  for (const k of keys) {
    const lt = local.ts[k] ?? 0;
    const rt = remote.ts[k] ?? (k in remote.state ? UNTRACKED - 1 : 0);
    const mine = lt > rt;
    const from = mine ? local : remote;
    if (k in from.state) state[k] = from.state[k];
    ts[k] = Math.max(lt, rt);
    if (mine) push = true;
    else if (fingerprint(local.state[k]) !== fingerprint(remote.state[k])) take.push(k);
  }
  return { merged: { state, ts }, take, push };
}

/**
 * When both sides have a chat, the merged chat is every message from either (mergeChats), not the
 * newer side's whole list: a window that was waiting for an answer would otherwise save over the
 * messages the other window added meanwhile. Takes it when this window lacks some, and sends it
 * (stamped `now`) when the bridge does.
 */
export function mergeChatField(result: MergeResult, local: unknown, remote: unknown, now: number, key = "h"): MergeResult {
  if (!Array.isArray(local) || !Array.isArray(remote)) return result;
  const union = mergeChats(local as ChatEntry[], remote as ChatEntry[]);
  const takeIt = !sameChat(union, local as ChatEntry[]);
  const sendIt = !sameChat(union, remote as ChatEntry[]);
  const state = { ...result.merged.state, [key]: union };
  const ts = { ...result.merged.ts };
  if (sendIt) ts[key] = Math.max(now, (ts[key] ?? 0) + 1);
  const take = result.take.filter((k) => k !== key);
  if (takeIt) take.push(key);
  return { merged: { state, ts }, take, push: result.push || sendIt };
}

export interface TreeLike {
  loadouts: { id: string; updated?: string }[];
}

/**
 * The first time a window joins, its own loadouts would lose to the bridge's. Rather than lose
 * them, keep both: the bridge's, plus any of this window's it doesn't have (newer copy of the same
 * id wins).
 */
export function unionLoadouts<T extends TreeLike>(remote: T, local: T): T {
  const byId = new Map(remote.loadouts.map((l) => [l.id, l]));
  for (const l of local.loadouts) {
    const r = byId.get(l.id);
    if (!r || (l.updated ?? "") > (r.updated ?? "")) byId.set(l.id, l);
  }
  return { ...remote, loadouts: [...byId.values()] };
}
