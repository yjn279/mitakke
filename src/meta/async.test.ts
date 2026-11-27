import { createLimiter, withTimeout } from './async';
import { FETCH_TIMEOUT_MS, MAX_CONCURRENT_FETCHES } from './limits';

describe('limits', () => {
  it('cuts off at 10 seconds and runs 3 at once', () => {
    expect(FETCH_TIMEOUT_MS).toBe(10_000);
    expect(MAX_CONCURRENT_FETCHES).toBe(3);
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
  it('fails and aborts the signal when too late', async () => {
    let aborted = false;
    await expect(
      withTimeout(10, (signal) => {
        signal.addEventListener('abort', () => (aborted = true));
        return new Promise<never>(() => {});
      }),
    ).rejects.toThrow('timed out');
    expect(aborted).toBe(true);
  });
});
