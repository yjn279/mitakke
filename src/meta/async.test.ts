import { createLimiter, withTimeout } from './async';
import { FETCH_TIMEOUT_MS, MAX_BODY_BYTES, MAX_CONCURRENT_FETCHES } from './limits';

describe('limits', () => {
  it('cuts off at 10 seconds, runs 3 at once and reads at most 2 MB', () => {
    expect(FETCH_TIMEOUT_MS).toBe(10_000);
    expect(MAX_CONCURRENT_FETCHES).toBe(3);
    expect(MAX_BODY_BYTES).toBe(2 * 1024 * 1024);
  });
});

describe('createLimiter', () => {
  it('runs at most max at once; all finish and results return', async () => {
    const limit = createLimiter(MAX_CONCURRENT_FETCHES);
    let running = 0;
    let peak = 0;
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        limit(async () => {
          running += 1;
          peak = Math.max(peak, running);
          await new Promise((r) => setTimeout(r, 5));
          running -= 1;
          return i;
        }),
      ),
    );
    expect(peak).toBe(3);
    expect(results).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('a failed task also frees its slot', async () => {
    const limit = createLimiter(1);
    await expect(limit(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    await expect(limit(async () => 'ok')).resolves.toBe('ok');
  });
});

describe('withTimeout', () => {
  it('returns the result when in time', async () => {
    await expect(withTimeout(1000, async () => 'done')).resolves.toBe('done');
  });
  it('only aborts the signal when too late; what run returns is kept, not rejected', async () => {
    const result = await withTimeout(10, async (signal) => {
      const partial = { title: 'kept' };
      await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve()));
      return { ...partial, aborted: signal.aborted };
    });
    expect(result).toEqual({ title: 'kept', aborted: true });
  });
  it('does not abort when run finishes in time', async () => {
    let signalSeen: AbortSignal | undefined;
    await withTimeout(20, async (signal) => {
      signalSeen = signal;
    });
    await new Promise((r) => setTimeout(r, 40));
    expect(signalSeen?.aborted).toBe(false);
  });
});
