import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dedupeInflight,
  runSummarySwr,
  useSummaryCacheStore,
} from './swr-cache';

describe('swr-cache', () => {
  beforeEach(() => {
    useSummaryCacheStore.getState().reset();
  });

  it('deduplicates concurrent in-flight requests for the same key', async () => {
    const inflight = new Map<string, Promise<unknown>>();
    const fetcher = vi.fn().mockResolvedValue({ count: 42 });

    const [a, b] = await Promise.all([
      dedupeInflight(inflight, 'same-key', fetcher),
      dedupeInflight(inflight, 'same-key', fetcher),
    ]);

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ count: 42 });
    expect(b).toEqual({ count: 42 });
    expect(inflight.size).toBe(0);
  });

  it('runSummarySwr immediately serves cached summary while revalidating silently', async () => {
    useSummaryCacheStore.getState().setEntry('my-space:tok-1', { step: 'cached' });

    const states: Array<{ data?: unknown; loading?: boolean }> = [];
    runSummarySwr(
      'my-space:tok-1',
      async () => ({ step: 'fresh' }),
      {
        onData: (data) => states.push({ data }),
        onLoadingChange: (loading) => states.push({ loading }),
        onError: () => {},
      },
    );

    expect(states[0]).toEqual({ data: { step: 'cached' } });
    expect(states[1]).toEqual({ loading: false });

    await vi.waitFor(() => {
      expect(states.some((s) => (s.data as { step?: string } | undefined)?.step === 'fresh')).toBe(
        true,
      );
    });
  });
});
