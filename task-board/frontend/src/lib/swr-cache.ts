import { create } from 'zustand';

/** 0s Fresh + 5m Stale window: cached UI renders immediately while background revalidation runs. */
export const SWR_STALE_TTL_MS = 5 * 60 * 1000;

export interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

export function isCacheHit<T>(
  entry: CacheEntry<T> | undefined | null,
  staleTtlMs: number = SWR_STALE_TTL_MS,
): entry is CacheEntry<T> {
  return Boolean(entry && entry.fetchedAt > 0 && Date.now() - entry.fetchedAt < staleTtlMs);
}

/** Deduplicate concurrent requests for the same key so StrictMode/rapid revisits share one in-flight call. */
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
  entries: Record<string, CacheEntry<unknown>>;
  getEntry: <T>(key: string) => CacheEntry<T> | undefined;
  setEntry: <T>(key: string, data: T) => void;
  invalidatePrefix: (prefix: string) => void;
  invalidateAll: () => void;
  reset: () => void;
}

export const useSummaryCacheStore = create<SummaryCacheState>((set, get) => ({
  entries: {},

  getEntry: <T,>(key: string) => get().entries[key] as CacheEntry<T> | undefined,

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
 * Stale-While-Revalidate helper (`0s` Fresh + `5m` Stale) for cross-page summary queries:
 * - Shows valid cached data immediately (`loading = false`) while revalidating in background.
 * - Deduplicates concurrent in-flight fetches for the same cache key.
 * - Preserves cached UI if background revalidation fails.
 */
export function runSummarySwr<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  callbacks: {
    isCancelled?: () => boolean;
    onData: (data: T, fromCache: boolean) => void;
    onLoadingChange: (loading: boolean) => void;
    onError: (err: unknown) => void;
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
        callbacks.onError(err);
      }
    })
    .finally(() => {
      if (!callbacks.isCancelled?.()) {
        callbacks.onLoadingChange(false);
      }
    });
}
