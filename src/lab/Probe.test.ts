import { readFileSync } from 'fs';
import { join } from 'path';

describe('Probe worklet', () => {
  it('only forwards the interval with scheduleOnRN and touches no shared value or JS function', () => {
    const source = readFileSync(join(__dirname, 'Probe.tsx'), 'utf8');
    const body = /useFrameCallback\(\(info\) => \{\s*'worklet';([\s\S]*?)\n  \}\);/.exec(source)?.[1];
    expect(body).toBeDefined();
    const calls = [...body!.matchAll(/([A-Za-z_.]+)\(/g)].map((m) => m[1]);
    expect(calls).toEqual(['scheduleOnRN']);
    expect(body).not.toMatch(/useSharedValue|\.get\(|\.set\(|\.modify\(/);
  });
});
