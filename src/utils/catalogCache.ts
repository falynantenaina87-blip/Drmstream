import { GroupedWork } from '../types';

const DB_NAME = 'dramastream_catalog_cache_db';
const DB_VERSION = 1;
const STORE_NAME = 'catalog_state';
const LEGACY_RECORD_KEY = 'full_catalog_v1';
const RECORD_KEY = 'full_catalog_v2_supabase';

export interface CachedCatalogSnapshot {
  works: GroupedWork[];
  synced: boolean;
  syncedAt: number;
  supabaseUrl?: string;
}

export function sortWorksAtoZ(works: GroupedWork[]): GroupedWork[] {
  return [...works].sort((a, b) =>
    a.titre_serie.localeCompare(b.titre_serie, 'fr', { sensitivity: 'base', numeric: true })
  );
}

export function stripVisualAssetsForHome(work: GroupedWork): GroupedWork {
  return {
    ...work,
    poster_url: '',
    backdrop_url: ''
  };
}

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open error'));
  });
}

export async function loadCachedCatalog(expectedSupabaseUrl?: string): Promise<CachedCatalogSnapshot | null> {
  try {
    const db = await openCacheDb();
    return await new Promise<CachedCatalogSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(LEGACY_RECORD_KEY);
      const getReq = store.get(RECORD_KEY);
      getReq.onsuccess = () => {
        const val = getReq.result as CachedCatalogSnapshot | undefined;
        if (!val || !Array.isArray(val.works) || val.works.length === 0) {
          resolve(null);
          return;
        }
        const normalizedExpected = (expectedSupabaseUrl || '').trim().replace(/\/+$/, '');
        const normalizedStored = (val.supabaseUrl || '').trim().replace(/\/+$/, '');
        if (normalizedExpected && normalizedStored !== normalizedExpected) {
          store.delete(RECORD_KEY);
          resolve(null);
          return;
        }
        resolve({
          ...val,
          works: sortWorksAtoZ(val.works.map(stripVisualAssetsForHome))
        });
      };
      getReq.onerror = () => reject(getReq.error);
    });
  } catch {
    return null;
  }
}

export async function saveCachedCatalog(
  works: GroupedWork[],
  synced: boolean,
  supabaseUrl?: string
): Promise<void> {
  if (works.length === 0) {
    await clearCachedCatalog();
    return;
  }
  try {
    const cleanWorks = sortWorksAtoZ(works.map(stripVisualAssetsForHome));
    const normalizedUrl = (supabaseUrl || '').trim().replace(/\/+$/, '');
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(LEGACY_RECORD_KEY);
      store.put(
        {
          works: cleanWorks,
          synced,
          syncedAt: Date.now(),
          supabaseUrl: normalizedUrl || undefined
        } satisfies CachedCatalogSnapshot,
        RECORD_KEY
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignorer si IndexedDB indisponible
  }
}

export async function updateCachedWorkEpisodes(work: GroupedWork, supabaseUrl?: string): Promise<void> {
  try {
    const existing = await loadCachedCatalog(supabaseUrl);
    if (!existing) return;
    const cleanTarget = stripVisualAssetsForHome({
      ...work,
      episodesCached: true
    });
    const found = existing.works.some(w => w.id === cleanTarget.id);
    const updatedWorks = found
      ? existing.works.map(w => (w.id === cleanTarget.id ? cleanTarget : w))
      : [...existing.works, cleanTarget];
    await saveCachedCatalog(updatedWorks, existing.synced, supabaseUrl ?? existing.supabaseUrl);
  } catch {
    // Ignorer
  }
}

export async function clearCachedCatalog(): Promise<void> {
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(LEGACY_RECORD_KEY);
      store.delete(RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignorer
  }
}
