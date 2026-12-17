import { clear, createStore, del, get, set } from 'idb-keyval';

/**
 * Export blobs and thumbnails live in IndexedDB rather than localStorage so
 * repeated exports never hit the small synchronous storage quota. Only this
 * browser profile on this device can read them.
 */
function artifactStore() {
  return createStore('instasharp-studio', 'artifacts');
}

export async function saveHistoryBlob(id: string, blob: Blob, thumbnail?: string): Promise<boolean> {
  try {
    const store = await artifactStore();
    await set(`blob:${id}`, blob, store);
    if (thumbnail) {
      try {
        await set(`thumb:${id}`, thumbnail, store);
      } catch {
        /* thumbnail is optional */
      }
    }
    return true;
  } catch (error) {
    console.warn('[instasharp] Could not persist export blob', error);
    return false;
  }
}

export async function loadHistoryBlob(id: string): Promise<Blob | undefined> {
  try {
    const store = await artifactStore();
    return await get<Blob>(`blob:${id}`, store);
  } catch {
    return undefined;
  }
}

export async function loadHistoryThumb(id: string): Promise<string | undefined> {
  try {
    const store = await artifactStore();
    return await get<string>(`thumb:${id}`, store);
  } catch {
    return undefined;
  }
}

export async function deleteHistoryBlob(id: string): Promise<void> {
  try {
    const store = await artifactStore();
    await del(`blob:${id}`, store);
    await del(`thumb:${id}`, store);
  } catch {
    /* ignore */
  }
}

export async function clearHistoryBlobs(): Promise<void> {
  try {
    const store = await artifactStore();
    await clear(store);
  } catch {
    /* ignore */
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* ignore */
  }
  return false;
}

export interface StorageInfo {
  usage: number;
  quota: number;
  supported: boolean;
  persisted: boolean;
}

export async function getStorageInfo(): Promise<StorageInfo> {
  try {
    if (navigator.storage?.estimate) {
      const estimate = await navigator.storage.estimate();
      const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
      return {
        usage: estimate.usage ?? 0,
        quota: estimate.quota ?? 0,
        supported: true,
        persisted,
      };
    }
  } catch {
    /* ignore */
  }
  return { usage: 0, quota: 0, supported: false, persisted: false };
}
