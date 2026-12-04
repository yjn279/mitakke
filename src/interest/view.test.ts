import { requireOptionalNativeModule } from 'expo';

import { getModelAvailability } from '../tagging/model';
import { connectionsView } from './view';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));

const mockRequire = requireOptionalNativeModule as jest.Mock;

afterEach(() => mockRequire.mockReset());

/** The view for what the device reports, through the real availability check. */
async function viewOnDevice(native: { availability: () => Promise<{ state: string; reason: string }> } | null) {
  mockRequire.mockReturnValue(native);
  return connectionsView((await getModelAvailability()).state);
}

describe('connectionsView', () => {
  it('shows the interest map when the model is available', async () => {
    expect(await viewOnDevice({ availability: async () => ({ state: 'available', reason: '' }) })).toBe('map');
  });

  it.each(['preparing', 'off', 'unsupported'] as const)('shows the site graph when the state is %s', async (state) => {
    expect(await viewOnDevice({ availability: async () => ({ state, reason: 'r' }) })).toBe('graph');
  });

  it('shows the site graph when the native module is missing', async () => {
    expect(await viewOnDevice(null)).toBe('graph');
  });

  it('shows the site graph until the state is known', () => {
    expect(connectionsView(null)).toBe('graph');
  });
});
