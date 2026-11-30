import { imageSize } from './imageSize';

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

describe('imageSize', () => {
  it('reads a PNG', () => {
    const bytes = new Uint8Array([0x89, ...ascii('PNG\r\n'), 0x1a, 0x0a, 0, 0, 0, 13, ...ascii('IHDR'), ...be32(1837), ...be32(1006)]);
    expect(imageSize(bytes)).toEqual({ width: 1837, height: 1006 });
  });

  it('reads a JPEG after other segments, with the height first', () => {
    const app1 = [0xff, 0xe1, 0, 6, 1, 2, 3, 4];
    const sof = [0xff, 0xc0, 0, 17, 8, 0x02, 0x00, 0x05, 0x00, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(imageSize(new Uint8Array([0xff, 0xd8, ...app1, ...sof]))).toEqual({ width: 1280, height: 512 });
  });

  it('reads a GIF', () => {
    expect(imageSize(new Uint8Array([...ascii('GIF89a'), 0x40, 0x01, 0xc8, 0x00, 0, 0]))).toEqual({ width: 320, height: 200 });
  });

  it('reads the three kinds of WebP', () => {
    const head = (kind: string) => [...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP'), ...ascii(kind), 0, 0, 0, 0];
    const lossy = new Uint8Array([...head('VP8 '), 0, 0, 0, 0x9d, 0x01, 0x2a, 0x40, 0x01, 0xc8, 0x00]);
    expect(imageSize(lossy)).toEqual({ width: 320, height: 200 });
    // 320 x 200 is stored as 319 and 199 in 14 bits each
    const bits = 319 | (199 << 14);
    const lossless = new Uint8Array([...head('VP8L'), 0x2f, bits & 255, (bits >>> 8) & 255, (bits >>> 16) & 255, (bits >>> 24) & 255, 0, 0, 0, 0, 0, 0]);
    expect(imageSize(lossless)).toEqual({ width: 320, height: 200 });
    const extended = new Uint8Array([...head('VP8X'), 0, 0, 0, 0, 0x3f, 0x01, 0, 0xc7, 0, 0, 0, 0]);
    expect(imageSize(extended)).toEqual({ width: 320, height: 200 });
  });

  it('is null for an unknown format, a short buffer, or a JPEG whose size is not in the bytes', () => {
    expect(imageSize(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(imageSize(new Uint8Array(40))).toBeNull();
    expect(imageSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0, 0, 0, 0, 0, 0]))).toBeNull();
  });
});
