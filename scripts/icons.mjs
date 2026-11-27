// Renders assets/icon/*.svg to 1024x1024 PNGs next to them (npm run icons).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Resvg } from '@resvg/resvg-js';

const dir = new URL('../assets/icon/', import.meta.url).pathname;

for (const file of readdirSync(dir).filter((name) => name.endsWith('.svg'))) {
  const png = new Resvg(readFileSync(join(dir, file)), {
    fitTo: { mode: 'width', value: 1024 },
  })
    .render()
    .asPng();
  writeFileSync(join(dir, file.replace(/\.svg$/, '.png')), png);
}
