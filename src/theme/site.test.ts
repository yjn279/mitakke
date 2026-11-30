import { palette } from './index';
import { siteLabel } from '../lib/site';
import { siteOptions } from '../lib/siteFilter';
import { colorOfSite, siteColor } from './site';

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

const web = (site: string, domain: string) => ({ platform: 'web' as const, site, domain });

describe('siteColor', () => {
  it('known platforms keep their own colour', () => {
    for (const platform of ['youtube', 'x', 'tiktok', 'instagram'] as const) {
      expect(siteColor({ platform, site: '', domain: 'anything.example' })).toBe(palette.platform[platform]);
      expect(colorOfSite(platform, 'whatever')).toBe(palette.platform[platform]);
    }
  });

  it('other sites get one of the site colours, decided by the site name', () => {
    expect(palette.sites).toHaveLength(8);
    expect(new Set(palette.sites).size).toBe(8);
    for (const site of ['Example', 'Note', 'a', 'News Example']) {
      const color = siteColor(web(site, 'one.example'));
      expect(palette.sites).toContain(color);
      expect(siteColor(web(site, 'another.example.co.jp'))).toBe(color);
      expect(colorOfSite('web', site)).toBe(color);
    }
  });

  it('two domains of one site share a colour: nasa.gov and science.nasa.gov are both Nasa', () => {
    expect(siteLabel(web('', 'nasa.gov'))).toBe('Nasa');
    expect(siteLabel(web('', 'science.nasa.gov'))).toBe('Nasa');
    expect(siteColor(web('', 'nasa.gov'))).toBe(siteColor(web('', 'science.nasa.gov')));
    expect(siteColor(web('', 'www.nasa.gov'))).toBe(siteColor(web('NASA ', 'nasa.gov')));
  });

  it('ignores case and surrounding spaces of the name, so the same site as the filter and the graph see it', () => {
    const color = siteColor(web('News Example', 'news.example.org'));
    expect(siteColor(web('news example', 'news2.example.org'))).toBe(color);
    expect(siteColor(web('  NEWS EXAMPLE ', 'x.example'))).toBe(color);
    expect(siteColor(web('News   Example', 'x.example'))).toBe(color);
    for (const site of ['Note', '\u30ce\u30fc\u30c8', 'The Extremely Long Site Name']) {
      expect(siteColor(web(` ${site.toUpperCase()}\t`, 'a.example'))).toBe(siteColor(web(site, 'b.example')));
    }
  });

  it('is the colour of the filter option and of the graph hub that carry the same name', () => {
    const items = [web('Same Site', 'a.example'), web('same site', 'b.example')];
    expect(siteOptions(items.map((item, i) => ({ ...item, savedAt: i })))).toHaveLength(1);
    expect(colorOfSite('web', 'Same Site')).toBe(siteColor(items[1]!));
  });

  it('spreads site names over the colours', () => {
    const used = new Set(Array.from({ length: 200 }, (_, i) => siteColor(web(`Site ${i}`, 'any.example'))));
    expect(used.size).toBe(8);
  });

  it('every site colour reads against the tag text as well as the weakest platform colour', () => {
    const platforms = [palette.platform.youtube, palette.platform.x, palette.platform.tiktok, palette.platform.instagram];
    const minimum = Math.min(...platforms.map((c) => contrast(c, palette.text)));
    for (const color of palette.sites) expect(contrast(color, palette.text)).toBeGreaterThanOrEqual(minimum);
  });
});
