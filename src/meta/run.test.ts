import { fetchPending, ioFor } from './run';
import { resolveMeta } from './resolve';

jest.mock('expo-sqlite', () => ({}));
jest.mock('./resolve', () => ({ resolveMeta: jest.fn() }));
jest.mock('./thumbnails', () => ({ deleteThumbnail: jest.fn(), downloadThumbnail: jest.fn() }));

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

describe('ioFor get', () => {
  it('returns the status with empty text for an error response without reading its body', async () => {
    const text = jest.fn();
    const body = { cancel: jest.fn() };
    global.fetch = jest.fn().mockResolvedValue({ status: 404, url: 'https://a.test/x', text, body }) as never;
    const io = ioFor('id', new AbortController().signal);
    await expect(io.get('https://a.test/x', 'html')).resolves.toEqual({
      status: 404,
      text: '',
      url: 'https://a.test/x',
    });
    expect(text).not.toHaveBeenCalled();
    expect(body.cancel).not.toHaveBeenCalled();
  });

  it('propagates a failed request', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as never;
    const io = ioFor('id', new AbortController().signal);
    await expect(io.get('https://a.test/x', 'html')).rejects.toThrow('offline');
  });
});

describe('fetchPending saves the material', () => {
  const material = { firstParagraph: 'p', pageTags: ['t'], hashtags: ['#h'] };
  const result = (status: string) => ({
    title: 'T', author: null, description: null, thumbnail: null, site: 'S', error: null, status, material,
  });
  const run = async (status: string, changes: number) => {
    (resolveMeta as jest.Mock).mockResolvedValue(result(status));
    const runAsync = jest.fn().mockResolvedValueOnce({ changes }).mockResolvedValue({ changes: 1 });
    const db = { getAllAsync: jest.fn().mockResolvedValue([{ id: `i${status}${changes}`, url: 'https://a.test/' }]), runAsync };
    await fetchPending(db as never, jest.fn(), false);
    return runAsync;
  };

  it('writes the material after the metadata when ok', async () => {
    const runAsync = await run('ok', 1);
    expect(runAsync).toHaveBeenCalledTimes(2);
    expect(runAsync.mock.calls[1].slice(1)).toEqual(['p', '["t"]', '["#h"]', 'iok1']);
  });

  it('does not write it when the fetch failed or the item was deleted', async () => {
    expect(await run('failed', 1)).toHaveBeenCalledTimes(1);
    expect(await run('ok', 0)).toHaveBeenCalledTimes(1);
  });
});
