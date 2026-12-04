/** Which view the "Connections" tab shows (pure). */
import type { ModelState } from '../tagging/model';

export type ConnectionsView = 'map' | 'graph';

/**
 * The interest map only where the on-device model is usable now. While it is still being prepared or Apple Intelligence is off,
 * the site graph stays (tagging waits and starts by itself once the model is available). Without the native module or below
 * iOS 26 the state is `unsupported`, the same as on any other device that cannot.
 */
export function connectionsView(state: ModelState | null): ConnectionsView {
  return state === 'available' ? 'map' : 'graph';
}
