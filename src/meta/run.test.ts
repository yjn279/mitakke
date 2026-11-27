import { ioFor } from './run';

jest.mock('expo-sqlite', () => ({}));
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
