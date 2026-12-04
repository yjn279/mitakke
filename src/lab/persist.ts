import { File, Paths } from 'expo-file-system';

/** The file under the app's Documents folder that holds the latest measurements (read with `simctl get_app_container`). */
export const METRICS_FILE = 'graph-lab-metrics.json';

export function writeMetrics(snapshot: object): void {
  new File(Paths.document, METRICS_FILE).write(JSON.stringify(snapshot, null, 2));
}

/** The file next to the metrics that lists what every hub got at the settled view (see `hubReport`). */
export const LABELS_FILE = 'graph-lab-labels.json';

export function writeLabels(report: object): void {
  new File(Paths.document, LABELS_FILE).write(JSON.stringify(report, null, 2));
}
