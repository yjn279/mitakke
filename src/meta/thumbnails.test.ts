import { File } from 'expo-file-system';

import { ContentError, thumbnailFailure, TransientError } from './errors';
import { downloadThumbnail } from './thumbnails';

jest.mock('expo-file-system', () => {
  const mockFiles = new Set<string>();
  class MockDirectory {
    create() {}
  }
  class MockFile {
    static files = mockFiles;
    static downloadFileAsync = jest.fn();
    name: string;
    constructor(_directory: unknown, name: string) {
      this.name = name;
    }
    get exists() {
      return mockFiles.has(this.name);
    }
    delete() {
      mockFiles.delete(this.name);
    }
  }
  return { Directory: MockDirectory, File: MockFile, Paths: { document: 'doc' } };
});

const mocked = File as unknown as { files: Set<string>; downloadFileAsync: jest.Mock };
const signal = new AbortController().signal;

describe('downloadThumbnail', () => {
  beforeEach(() => mocked.files.clear());

  it('returns the saved name and leaves the file', async () => {
    mocked.downloadFileAsync.mockImplementationOnce(async (_url: string, file: { name: string }) => {
      mocked.files.add(file.name);
    });
    await expect(downloadThumbnail('https://x/a.jpg', 'a.jpg', signal)).resolves.toBe('a.jpg');
    expect(mocked.files.has('a.jpg')).toBe(true);
  });

  it('removes a partial file when the download stops, and rethrows', async () => {
    mocked.downloadFileAsync.mockImplementationOnce(async (_url: string, file: { name: string }) => {
      mocked.files.add(file.name);
      throw new Error('aborted');
    });
    await expect(downloadThumbnail('https://x/a.jpg', 'a.jpg', signal)).rejects.toThrow('aborted');
    expect(mocked.files.has('a.jpg')).toBe(false);
  });
});

describe('thumbnailFailure', () => {
  it('HTTP 5xx and 429 and a lost connection retry; other statuses and file errors fail', () => {
    const kind = (message: string) => thumbnailFailure(new Error(message)).constructor;
    expect(kind('Unable to download a file: response has status 503')).toBe(TransientError);
    expect(kind('Unable to download a file: server returned HTTP 429')).toBe(TransientError);
    expect(kind('Unable to download a file: The Internet connection appears to be offline.')).toBe(TransientError);
    expect(kind('Unable to download a file: response has status 403')).toBe(ContentError);
    expect(kind('Unable to download a file: server returned HTTP 404')).toBe(ContentError);
    expect(kind('Unable to download a file: Failed to move downloaded file: disk full')).toBe(ContentError);
  });
});
