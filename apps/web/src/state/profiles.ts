import type { Goal } from "../data/ranking.ts";

export interface BuildProfile {
  id: string;
  name: string;
  characterCode: string;
  targetCode: string | null;
  progress?: { done: string[]; goal: Goal };
  description?: string;
  updated?: string;
}

const STORE = "profiles";

async function withProfiles<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("poetool.profiles", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = operation(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(request.error ?? transaction.error);
    });
  } finally {
    database.close();
  }
}

export const listProfiles = () => withProfiles<BuildProfile[]>("readonly", (store) => store.getAll());
export const saveProfile = (profile: BuildProfile) => withProfiles("readwrite", (store) => store.put(profile));
export const deleteProfile = (id: string) => withProfiles("readwrite", (store) => store.delete(id));

const buildCode = (code: unknown): code is string =>
  typeof code === "string" && code.length <= 1024 * 1024 && /^[A-Za-z0-9+/_-]{4,}={0,2}$/.test(code);

export async function importProfiles(file: File): Promise<number> {
  const fail = () => new Error("Choose a valid POETool profiles backup.");
  if (file.size > 16 * 1024 * 1024) throw fail();
  const backup = JSON.parse(await file.text());
  if (backup?.version !== 1 || !Array.isArray(backup.profiles) || backup.profiles.length > 100) throw fail();
  const profiles: BuildProfile[] = backup.profiles.map((profile: Partial<BuildProfile> | null) => {
    if (
      !profile ||
      typeof profile.name !== "string" ||
      !profile.name.trim() ||
      profile.name.length > 80 ||
      !buildCode(profile.characterCode) ||
      (profile.targetCode !== null && !buildCode(profile.targetCode))
    )
      throw fail();
    const progress = profile.progress;
    if (
      progress !== undefined &&
      (!progress ||
        !Array.isArray(progress.done) ||
        progress.done.length > 100 ||
        !progress.done.every((id) => typeof id === "string" && id.length <= 120) ||
        !["balanced", "damage", "toughness"].includes(progress.goal))
    )
      throw fail();
    return {
      id: crypto.randomUUID(),
      name: profile.name,
      characterCode: profile.characterCode,
      targetCode: profile.targetCode,
      progress: progress ? { done: progress.done, goal: progress.goal } : undefined,
      description: typeof profile.description === "string" ? profile.description.slice(0, 160) : undefined,
      updated: new Date().toISOString(),
    };
  });
  if (!profiles.length) return 0;
  await withProfiles("readwrite", (store) => {
    for (const profile of profiles.slice(0, -1)) store.add(profile);
    return store.add(profiles.at(-1)!);
  });
  return profiles.length;
}
