import type { LogicEdge, LogicNode, LogicValue } from '@/types/circuit';

export type LogicFamily = '3.3V' | '5.0V';

export interface SignalTelemetry {
  name: string;
  currentValue: LogicValue;
  railLabel: string;
  dutyCyclePct: number;
  risingEdges: number;
  fallingEdges: number;
  frequencyHz: number;
  logicDepth: number;
  propagationDelayNs: number;
}

export function formatRailLevel(value: LogicValue, family: LogicFamily): string {
  if (value === '1') return `HIGH (${family === '3.3V' ? '3.30V' : '5.00V'})`;
  if (value === '0') return 'LOW (0.00V)';
  if (value === 'E') return 'SHORT (ERR)';
  return 'FLOAT (Hi-Z)';
}

/**
 * Computes longest upstream combinational path (logic depth) to a node.
 * Assumes ~5 ns per gate stage for quick educational timing telemetry.
 */
export function computeLogicDepth(
  targetNodeId: string,
  nodes: LogicNode[],
  edges: LogicEdge[],
  visited = new Set<string>()
): number {
  if (visited.has(targetNodeId)) return 0;
  visited.add(targetNodeId);

  const node = nodes.find((n) => n.id === targetNodeId);
  if (!node) return 0;

  if (
    node.data.kind === 'switch' ||
    node.data.kind === 'clock' ||
    node.data.kind === 'vcc' ||
    node.data.kind === 'gnd' ||
    node.data.kind === 'button' ||
    node.data.kind === 'dip4' ||
    node.data.kind === 'const_byte'
  ) {
    return 0;
  }

  const incoming = edges.filter(
    (e) => e.target === targetNodeId && e.data?.diffStatus !== 'remove'
  );
  if (incoming.length === 0) return 0;

  let maxParent = 0;
  for (const e of incoming) {
    const parentDepth = computeLogicDepth(e.source, nodes, edges, new Set(visited));
    if (parentDepth > maxParent) maxParent = parentDepth;
  }
  return maxParent + 1;
}

export function computeSignalTelemetry(
  name: string,
  history: LogicValue[],
  family: LogicFamily,
  nodes: LogicNode[],
  edges: LogicEdge[],
  targetNodeId?: string,
  tickPeriodSec = 0.7
): SignalTelemetry {
  const currentValue = history[history.length - 1] ?? 'X';
  const highCount = history.filter((v) => v === '1').length;
  const dutyCyclePct = history.length > 0 ? Math.round((highCount / history.length) * 100) : 0;

  let risingEdges = 0;
  let fallingEdges = 0;
  for (let i = 1; i < history.length; i++) {
    const prev = history[i - 1];
    const curr = history[i];
    if (prev !== '1' && curr === '1') risingEdges += 1;
    else if (prev === '1' && curr !== '1') fallingEdges += 1;
  }

  const elapsedSec = Math.max(tickPeriodSec * Math.max(history.length - 1, 1), tickPeriodSec);
  const frequencyHz = Number((risingEdges / elapsedSec).toFixed(2));
  const logicDepth = targetNodeId ? computeLogicDepth(targetNodeId, nodes, edges) : 0;
  const propagationDelayNs = logicDepth * 5;

  return {
    name,
    currentValue,
    railLabel: formatRailLevel(currentValue, family),
    dutyCyclePct,
    risingEdges,
    fallingEdges,
    frequencyHz,
    logicDepth,
    propagationDelayNs,
  };
}
