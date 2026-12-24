import { dehydrate, hydrate, type DehydratedState, type QueryClient } from "@tanstack/react-query";

const DB_NAME = "caisseafrica-offline";
const DB_VERSION = 1;
const SNAPSHOTS = "snapshots";
const OUTBOX = "outbox";

type Snapshot = { key: string; value: unknown };
export type OfflineOperation = {
  id: string;
  userId: string;
  kind: "sale" | "stock";
  payload: unknown;
  createdAt: string;
};

export function isOfflineFailure(error?: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const message = error instanceof Error
    ? error.message
    : error && typeof error === "object" && "message" in error
      ? String(error.message)
      : "";
  return /failed to fetch|fetch failed|network error|network request failed|load failed/i.test(message);
}

let database: Promise<IDBDatabase> | null = null;
const boundClients = new WeakMap<QueryClient, { key: string; timer?: ReturnType<typeof setTimeout>; state: DehydratedState }>();

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("Stockage hors ligne indisponible."));
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SNAPSHOTS)) db.createObjectStore(SNAPSHOTS, { keyPath: "key" });
        if (!db.objectStoreNames.contains(OUTBOX)) db.createObjectStore(OUTBOX, { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("Ouverture du stockage impossible."));
      request.onblocked = () => reject(new Error("Le stockage hors ligne est bloqué par un autre onglet."));
    }).catch((error) => {
      database = null;
      throw error;
    });
  }
  return database;
}

export async function readOfflineSnapshot<T>(key: string): Promise<T | null> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const request = db.transaction(SNAPSHOTS, "readonly").objectStore(SNAPSHOTS).get(key);
      request.onsuccess = () => resolve((request.result as Snapshot | undefined)?.value as T ?? null);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  }
}

export async function writeOfflineSnapshot(key: string, value: unknown): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOTS, "readwrite");
      tx.objectStore(SNAPSHOTS).put({ key, value } satisfies Snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    // The online app remains usable if local storage is unavailable.
  }
}

export async function restoreOfflineQueryCache(queryClient: QueryClient, userId: string): Promise<void> {
  const key = `query-cache:${userId}`;
  const saved = await readOfflineSnapshot<DehydratedState>(key);
  const binding = boundClients.get(queryClient);
  if (binding) {
    binding.key = key;
    if (saved) hydrate(queryClient, saved);
    binding.state = dehydrate(queryClient);
    return;
  }
  if (saved) hydrate(queryClient, saved);
  const nextBinding = { key, state: dehydrate(queryClient) };
  boundClients.set(queryClient, nextBinding);
  queryClient.getQueryCache().subscribe(() => {
    nextBinding.state = dehydrate(queryClient);
    if (nextBinding.timer) clearTimeout(nextBinding.timer);
    nextBinding.timer = setTimeout(() => {
      void writeOfflineSnapshot(nextBinding.key, nextBinding.state);
    }, 350);
  });
}

export async function enqueueOfflineOperation(
  userId: string,
  kind: OfflineOperation["kind"],
  id: string,
  payload: unknown,
): Promise<void> {
  const db = await openDatabase();
  const entry: OfflineOperation = { id, userId, kind, payload, createdAt: new Date().toISOString() };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(OUTBOX, "readwrite");
    tx.objectStore(OUTBOX).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  if (typeof window !== "undefined") window.dispatchEvent(new Event("offline-queue-updated"));
}

export async function pendingOfflineOperations(userId: string): Promise<OfflineOperation[]> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const request = db.transaction(OUTBOX, "readonly").objectStore(OUTBOX).getAll();
      request.onsuccess = () => resolve((request.result as OfflineOperation[]).filter((item) => item.userId === userId).sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      request.onerror = () => reject(request.error);
    });
  } catch {
    return [];
  }
}

export async function removeOfflineOperation(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(OUTBOX, "readwrite");
    tx.objectStore(OUTBOX).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
