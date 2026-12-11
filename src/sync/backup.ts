// A backup file of everything the app keeps in this browser (character, guide, tree loadouts,
// ascendancy plans, chat, league, settings), to restore after clearing the browser or on another
// PC. It never holds the OpenRouter key, nor this browser's link to the overlay.

const APP = "exile-companion";
/** Kept out: the key and connect state stay on the device; the overlay link is per browser. */
const SKIP = new Set(["ec.ai.key", "ec.ai.pkce", "ec.bridge"]);
const MAX_BYTES = 20 * 1024 * 1024;

type Store = Pick<Storage, "length" | "key" | "getItem" | "setItem">;

export interface Backup {
  app: typeof APP;
  v: 1;
  saved: string;
  data: Record<string, string>;
}

const ours = (k: string | null): k is string => !!k && k.startsWith("ec.") && !SKIP.has(k);

export function makeBackup(storage: Store = localStorage, now = new Date()): Backup {
  const data: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!ours(k)) continue;
    const v = storage.getItem(k);
    if (v !== null) data[k] = v;
  }
  return { app: APP, v: 1, saved: now.toISOString(), data };
}

/** What a backup holds, in words, for the restore question. */
export function describeBackup(b: Backup): string[] {
  const has = (k: string) => k in b.data;
  const out: string[] = [];
  if (has("ec.character")) out.push("Your character");
  if (has("ec.build")) out.push("Build guide and ticks");
  if (has("ec.tree")) {
    try {
      const n = (JSON.parse(b.data["ec.tree"]) as { loadouts?: unknown[] }).loadouts?.length ?? 0;
      out.push(`${n} tree loadout${n === 1 ? "" : "s"}`);
    } catch {
      out.push("Tree loadouts");
    }
  }
  if (has("ec.ascendancies")) out.push("Ascendancy plans");
  if (has("ec.chat")) out.push("Chat history");
  if (Object.keys(b.data).some((k) => k.startsWith("ec.") && !["ec.character", "ec.build", "ec.tree", "ec.ascendancies", "ec.chat"].includes(k))) out.push("Settings (league, AI model, tour)");
  return out;
}

/** Reads a backup file's text; undefined if it isn't one of ours. */
export function readBackup(text: string): Backup | undefined {
  if (text.length > MAX_BYTES) return undefined;
  try {
    const j = JSON.parse(text) as Partial<Backup>;
    if (j?.app !== APP || j.v !== 1 || !j.data || typeof j.data !== "object") return undefined;
    const data: Record<string, string> = {};
    for (const [k, v] of Object.entries(j.data)) if (ours(k) && typeof v === "string") data[k] = v;
    return { app: APP, v: 1, saved: typeof j.saved === "string" ? j.saved : "", data };
  } catch {
    return undefined;
  }
}

/** Writes a backup into this browser (replacing what it holds). Returns the number of entries. */
export function restoreBackup(b: Backup, storage: Store = localStorage): number {
  let n = 0;
  for (const [k, v] of Object.entries(b.data)) {
    if (!ours(k)) continue;
    storage.setItem(k, v);
    n++;
  }
  return n;
}

export const backupFileName = (now = new Date()) => `exile-companion-backup-${now.toISOString().slice(0, 10)}.json`;

/**
 * Asks the browser to keep this site's data when the disk runs low (it may already). Returns
 * whether it will. Called when the player opens Save and sync, so no browser asks unprompted.
 */
export async function keepData(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
