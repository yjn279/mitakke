import { buildGraph } from '../graph/build';
import { levelOfDetail } from '../graph/detail';
import { fitToScreen, stretchToScreen } from '../graph/fit';
import { labItems } from '../graph/fixtures';
import { layoutGraph } from '../graph/layout';
import { hubReport } from './hubReport';

describe('hubReport', () => {
  it('lists every hub, heaviest first, with how it is named or why it is not', () => {
    const size = { width: 390, height: 700 };
    const graph = buildGraph(labItems(1000));
    const positions = stretchToScreen(layoutGraph(graph), size, 40);
    const view = fitToScreen(positions, size, 40);
    const nameOf = (hub: { label: string }) => hub.label;
    const detail = levelOfDetail({ graph, positions, spacing: 1, view, size, nameOf, measure: (hub) => ({ width: hub.label.length * 7, height: 14 }), explain: true });
    const report = hubReport(graph, positions, view, detail, nameOf);
    expect(report.hubs).toHaveLength(graph.nodes.filter((n) => n.kind === 'hub').length);
    for (let i = 1; i < report.hubs.length; i++) expect(report.hubs[i - 1]!.weight).toBeGreaterThanOrEqual(report.hubs[i]!.weight);
    for (const hub of report.hubs) {
      if (hub.shownAs === 'none') expect(hub.reason).not.toBeNull();
      else expect(hub.box).not.toBeNull();
    }
  });
});
