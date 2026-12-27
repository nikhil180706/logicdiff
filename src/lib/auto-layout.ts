import { COMPONENT_CATALOG } from '@/lib/components-catalog';
import type { LogicEdge, LogicNode } from '@/types/circuit';

/**
 * Crisp left-to-right orthogonal schematic auto-layout powered by ELKjs.
 * Uses dynamic import so SSR stays lightweight and Chromebook-friendly.
 */
export async function applyOrthogonalLayout(
  nodes: LogicNode[],
  edges: LogicEdge[]
): Promise<LogicNode[]> {
  if (nodes.length === 0) return nodes;

  try {
    const ELKModule = await import('elkjs/lib/elk.bundled.js');
    const ELK = ELKModule.default;
    const elk = new ELK();

    const graph = {
      id: 'logicdiff-root',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'RIGHT',
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.spacing.nodeNode': '48',
        'elk.layered.spacing.nodeNodeBetweenLayers': '92',
        'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
        'elk.padding': '[top=36,left=36,bottom=36,right=36]',
      },
      children: nodes.map((n) => {
        const spec = COMPONENT_CATALOG[n.data.kind];
        return {
          id: n.id,
          width: spec?.width ?? 90,
          height: spec?.height ?? 54,
        };
      }),
      edges: edges
        .filter((e) => e.data?.diffStatus !== 'remove')
        .map((e) => ({
          id: e.id,
          sources: [e.source],
          targets: [e.target],
        })),
    };

    const laidOut = await elk.layout(graph);
    const posMap = new Map<string, { x: number; y: number }>();
    for (const child of laidOut.children ?? []) {
      posMap.set(child.id, {
        x: Math.round(child.x ?? 0),
        y: Math.round(child.y ?? 0),
      });
    }

    return nodes.map((n) => ({
      ...n,
      position: posMap.get(n.id) ?? n.position,
    }));
  } catch {
    // Graceful fallback: simple column arrange if ELK fails in restricted environments
    return nodes.map((n, idx) => ({
      ...n,
      position: {
        x: 60 + Math.floor(idx / 4) * 190,
        y: 60 + (idx % 4) * 115,
      },
    }));
  }
}
