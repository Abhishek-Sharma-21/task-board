import { create } from 'zustand';

/**
 * Mobile port of the web app's `frontend/src/lib/swr-cache.ts`:
 * stale-while-revalidate for route-level queries. Revisiting a screen shows
 * the cached payload instantly while a background fetch (deduped across
 * concurrent callers) refreshes it; a failed revalidation keeps the cached
 * UI instead of blanking the screen.
 *
 * The cache is in-memory (zustand store). Tab/stack screens keep data in the
 * workspace store too; this layer covers per-route fetches (project details,
 * member candidates) that are not part of that store. It intentionally does
 * not persist to disk — SecureStore caps values at 2 KB and no AsyncStorage
 * dependency is installed — so a cold start still shows skeletons first.
 */

/** How long an entry is considered fresh enough to skip the loading state. */
export const SWR_STALE_TTL_MS = 5 * 60 * 1000;

/** Focus/AppState revalidation threshold for the workspace summary. */
export const WORKSPACE_REVALIDATE_STALE_MS = 30 * 1000;

export interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

/** Shape of the cached workspace summary for instant restore on switch. */
export interface WorkspaceSummaryCache {
  dashboard: unknown;
  projects: unknown[];
  tasks: unknown[];
  preferences: unknown;
}

export function isCacheHit<T>(
  entry: CacheEntry<T> | undefined | null,
  staleTtlMs: number = SWR_STALE_TTL_MS,
): entry is CacheEntry<T> {
  return Boolean(entry && entry.fetchedAt > 0 && Date.now() - entry.fetchedAt < staleTtlMs);
}

/** Deduplicate concurrent requests for the same key so rapid revisits and
 *  focus storms share one in-flight call. */
export function dedupeInflight<T>(
  inflightMap: Map<string, Promise<unknown>>,
  key: string,
  fetcher: () => Promise<T>,
): Promise<T> {
  const existing = inflightMap.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const promise = fetcher().finally(() => {
    inflightMap.delete(key);
  });
  inflightMap.set(key, promise);
  return promise;
}

export function invalidateRecordByPrefix<T>(
  record: Record<string, T>,
  prefix: string,
): Record<string, T> {
  const next: Record<string, T> = {};
  for (const [k, v] of Object.entries(record)) {
    if (!k.startsWith(prefix)) {
      next[k] = v;
    }
  }
  return next;
}

interface SummaryCacheState {
  entries: Record<string, CacheEntry<WorkspaceSummaryCache | unknown>>;
  getEntry: <T>(key: string) => CacheEntry<T> | undefined;
  getAllEntries: () => Record<string, CacheEntry<WorkspaceSummaryCache | unknown>>;
  setEntry: <T>(key: string, data: T) => void;
  invalidatePrefix: (prefix: string) => void;
  invalidateAll: () => void;
  reset: () => void;
}

export const useSummaryCacheStore = create<SummaryCacheState>((set, get) => ({
  entries: {},

  getEntry: <T,>(key: string) => get().entries[key] as CacheEntry<T> | undefined,

  getAllEntries: () => get().entries,

  setEntry: <T,>(key: string, data: T) =>
    set((s) => ({
      entries: {
        ...s.entries,
        [key]: { data, fetchedAt: Date.now() },
      },
    })),

  invalidatePrefix: (prefix: string) =>
    set((s) => ({
      entries: invalidateRecordByPrefix(s.entries, prefix),
    })),

  invalidateAll: () => set({ entries: {} }),

  reset: () => set({ entries: {} }),
}));

const inflightSummaryRequests = new Map<string, Promise<unknown>>();

/**
 * Stale-while-revalidate helper for route queries:
 * - Cache hit: `onData(cached, true)` + `onLoadingChange(false)` immediately,
 *   then the fetcher still runs in the background and calls `onData` again.
 * - Cache miss: `onLoadingChange(true)` until the fetch settles.
 * - Background failure with cache: cached UI is preserved (no `onError`).
 */
export function runSwr<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  callbacks: {
    isCancelled?: () => boolean;
    onData: (data: T, fromCache: boolean) => void;
    onLoadingChange: (loading: boolean) => void;
    onError?: (err: unknown) => void;
  },
): void {
  const store = useSummaryCacheStore.getState();
  const cached = store.getEntry<T>(cacheKey);
  const hasCache = isCacheHit(cached);

  if (hasCache) {
    callbacks.onData(cached.data, true);
    callbacks.onLoadingChange(false);
  } else {
    callbacks.onLoadingChange(true);
  }

  void dedupeInflight(inflightSummaryRequests, cacheKey, fetcher)
    .then((fresh) => {
      useSummaryCacheStore.getState().setEntry(cacheKey, fresh);
      if (!callbacks.isCancelled?.()) {
        callbacks.onData(fresh, false);
      }
    })
    .catch((err) => {
      if (!callbacks.isCancelled?.() && !hasCache) {
        callbacks.onError?.(err);
      }
    })
    .finally(() => {
      if (!callbacks.isCancelled?.()) {
        callbacks.onLoadingChange(false);
      }
    });
}
