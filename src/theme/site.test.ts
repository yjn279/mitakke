import { palette } from './index';
import { siteColor } from './site';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe('siteColor', () => {
  it('known platforms keep their own colour', () => {
    for (const platform of ['youtube', 'x', 'tiktok', 'instagram'] as const) {
      expect(siteColor({ platform, domain: 'anything.example' })).toBe(palette.platform[platform]);
    }
  });

  it('other sites get one of the site colours, the same for the same domain, with or without www.', () => {
    expect(palette.sites).toHaveLength(8);
    expect(new Set(palette.sites).size).toBe(8);
    for (const domain of ['example.com', 'blog.example.co.jp', 'a.dev', 'localhost', '192.168.0.1']) {
      const color = siteColor({ platform: 'web', domain });
      expect(palette.sites).toContain(color);
      expect(siteColor({ platform: 'web', domain })).toBe(color);
      expect(siteColor({ platform: 'web', domain: `www.${domain}` })).toBe(color);
    }
  });

  it('spreads domains over the colours', () => {
    const used = new Set(Array.from({ length: 200 }, (_, i) => siteColor({ platform: 'web', domain: `site${i}.example` })));
    expect(used.size).toBe(8);
  });

  it('every site colour reads against the tag text as well as the weakest platform colour', () => {
    const platforms = [palette.platform.youtube, palette.platform.x, palette.platform.tiktok, palette.platform.instagram];
    const minimum = Math.min(...platforms.map((c) => contrast(c, palette.text)));
    for (const color of palette.sites) expect(contrast(color, palette.text)).toBeGreaterThanOrEqual(minimum);
  });
});
