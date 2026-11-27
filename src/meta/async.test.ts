import { createLimiter, withTimeout } from './async';
import { FETCH_TIMEOUT_MS, MAX_CONCURRENT_FETCHES } from './limits';

describe('limits', () => {
  it('打ち切りは10秒、同時実行は3件', () => {
    expect(FETCH_TIMEOUT_MS).toBe(10_000);
    expect(MAX_CONCURRENT_FETCHES).toBe(3);
  });
});

describe('createLimiter', () => {
  it('同時に走るのは max 件まで。すべて完了し、結果が返る', async () => {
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

  it('失敗した処理も枠を返す', async () => {
    const limit = createLimiter(1);
    await expect(limit(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    await expect(limit(async () => 'ok')).resolves.toBe('ok');
  });
});

describe('withTimeout', () => {
  it('間に合えば結果を返す', async () => {
    await expect(withTimeout(1000, async () => 'done')).resolves.toBe('done');
  });
  it('間に合わなければ失敗にして signal を中断する', async () => {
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
