export interface BuildProfile {
  id: string;
  name: string;
  characterCode: string;
  targetCode: string | null;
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
