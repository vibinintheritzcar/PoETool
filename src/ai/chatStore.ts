// Where the chat keeps its history (this browser's localStorage), shared by the chat and the
// overlay bridge (src/sync/bridge.ts), which syncs it between the companion window and a linked tab.

export const CHAT_STORE = "ec.chat";
/** The bridge replaced the saved chat: an open chat should show it. */
export const CHAT_SYNC_EVENT = "ec-chat-store";
/** The chat saved a change: the bridge sends it on. */
export const CHAT_SAVED_EVENT = "ec-chat-saved";

/** How many messages the chat keeps. */
export const CHAT_KEEP = 40;

/**
 * One chat message as saved. `id` and `at` (ms) let two windows' chats be merged message by
 * message rather than one overwriting the other. "New chat" saves a `cleared` marker (no text, not
 * shown) so the clear reaches the other window too and older messages don't come back.
 */
export interface ChatEntry {
  id?: string;
  at?: number;
  role: "user" | "assistant";
  text: string;
  cleared?: boolean;
  [more: string]: unknown;
}

let counter = 0;
/** A new message's id and time. */
export function stampEntry<T extends ChatEntry>(entry: T, now = Date.now()): T & { id: string; at: number } {
  return { ...entry, id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}${(counter++).toString(36)}`, at: now };
}

/** The marker "New chat" saves. */
export function clearMarker(now = Date.now()): ChatEntry {
  return { id: `clear-${now.toString(36)}`, at: now, role: "user", text: "", cleared: true };
}

/** Gives saved messages from before ids existed a stable id (same history, same ids, in any window). */
export function withIds<T extends ChatEntry>(entries: T[]): T[] {
  return entries.map((e, i) => {
    if (e.id && typeof e.at === "number") return e;
    let h = 0x811c9dc5;
    const s = `${e.role}:${e.text}`;
    for (let j = 0; j < s.length; j++) h = Math.imul(h ^ s.charCodeAt(j), 0x01000193);
    return { ...e, id: e.id ?? `old-${i}-${(h >>> 0).toString(36)}`, at: typeof e.at === "number" ? e.at : i };
  });
}

/**
 * Merges two windows' chats: every message either has, once, in time order; messages from before
 * the newest "New chat" are dropped; the newest CHAT_KEEP stay. A message both have keeps `mine`'s
 * copy (the bridge may have dropped its cards).
 */
export function mergeChats<T extends ChatEntry>(mine: T[], theirs: T[]): T[] {
  const byId = new Map<string, T>();
  for (const e of withIds(theirs)) byId.set(e.id!, e);
  for (const e of withIds(mine)) byId.set(e.id!, e);
  const all = [...byId.values()].sort((a, b) => a.at! - b.at! || (a.id! < b.id! ? -1 : a.id! > b.id! ? 1 : 0));
  const clearAt = Math.max(-Infinity, ...all.filter((e) => e.cleared).map((e) => e.at!));
  const kept = all.filter((e) => (e.cleared ? e.at === clearAt : e.at! > clearAt));
  const marker = kept[0]?.cleared ? kept[0] : undefined;
  const messages = kept.filter((e) => !e.cleared).slice(-CHAT_KEEP);
  return marker ? [marker, ...messages] : messages;
}

/** The same messages (ids and text) in the same order. */
export function sameChat(a: ChatEntry[], b: ChatEntry[]): boolean {
  const ia = withIds(a);
  const ib = withIds(b);
  return ia.length === ib.length && ia.every((e, i) => e.id === ib[i].id && e.text === ib[i].text && !!e.cleared === !!ib[i].cleared);
}
