import {
  computeTruthTable,
  simulateCircuit,
  type SequentialState,
  type TruthTableRow,
} from '@/lib/simulator';
import type {
  CircuitDiffSummary,
  ComponentKind,
  LogicEdge,
  LogicNode,
  LogicValue,
} from '@/types/circuit';

export interface CircuitPatch {
  id: string;
  title: string;
  explanation: string;
  removeEdgeIds?: string[];
  addEdges?: LogicEdge[];
  replaceGateKinds?: Array<{ nodeId: string; newKind: ComponentKind; newLabel?: string }>;
}

export interface TruthTableDiffRow {
  inputs: Record<string, LogicValue>;
  before: Record<string, LogicValue>;
  after: Record<string, LogicValue>;
  changedOutputs: string[];
}

export interface BlastRadiusResult {
  targetType: 'node' | 'edge';
  targetId: string;
  targetLabel: string;
  forcedValue: LogicValue;
  affectedNodeIds: string[];
  affectedEdgeIds: string[];
  flippedRows: TruthTableDiffRow[];
  totalRows: number;
}

export interface RootCauseResult {
  failingNodeIds: string[];
  failingLabel: string;
  reason: string;
  tutorHints: string[];
  proposedPatch: CircuitPatch | null;
}

/**
 * Apply a patch purely in memory (no store mutation) for anti-hallucination verification.
 */
export function applyPatchInMemory(
  nodes: LogicNode[],
  edges: LogicEdge[],
  patch: CircuitPatch
): { nodes: LogicNode[]; edges: LogicEdge[] } {
  const removeSet = new Set(patch.removeEdgeIds ?? []);
  const keptEdges = edges
    .filter((e) => !removeSet.has(e.id))
    .map((e) => ({ ...e, data: { ...e.data, value: e.data?.value ?? 'X' } }));

  const existingIds = new Set(keptEdges.map((e) => e.id));
  for (const addE of patch.addEdges ?? []) {
    if (!existingIds.has(addE.id)) {
      keptEdges.push({
        ...addE,
        data: { ...addE.data, value: addE.data?.value ?? 'X', diffStatus: undefined },
      });
    }
  }

  const replaceMap = new Map(
    (patch.replaceGateKinds ?? []).map((r) => [r.nodeId, r])
  );
  const patchedNodes = nodes.map((n) => {
    const rep = replaceMap.get(n.id);
    if (!rep) return n;
    return {
      ...n,
      data: {
        ...n.data,
        kind: rep.newKind,
        label: rep.newLabel ?? n.data.label,
        diffStatus: undefined,
      },
    };
  });

  return { nodes: patchedNodes, edges: keptEdges };
}

/**
 * Anti-hallucination guardrail: deterministically tests a proposed patch
 * before presenting the Accept / Reject overlay to the user.
 */
export function verifyPatch(
  nodes: LogicNode[],
  edges: LogicEdge[],
  patch: CircuitPatch,
  sequentialState: Record<string, SequentialState> = {}
): CircuitDiffSummary {
  const patched = applyPatchInMemory(nodes, edges, patch);
  const sim = simulateCircuit(patched.nodes, patched.edges, sequentialState, false);

  const tt = computeTruthTable(sim.nodes, sim.edges);
  if (tt.rows.length > 0) {
    let passed = 0;
    for (const row of tt.rows) {
      const hasInvalid = Object.values(row.outputs).some((v) => v === 'X' || v === 'E');
      if (!hasInvalid) passed += 1;
    }
    return {
      id: patch.id,
      title: patch.title,
      passedRows: passed,
      totalRows: tt.rows.length,
      verified: passed === tt.rows.length && !sim.hasContention,
    };
  }

  // Fallback for sequential circuits without switches/LEDs
  const leds = sim.nodes.filter((n) => n.data.kind === 'led');
  const total = Math.max(leds.length, 1);
  const passed =
    leds.length > 0
      ? leds.filter((l) => l.data.pinValues?.in === '0' || l.data.pinValues?.in === '1').length
      : sim.hasContention
        ? 0
        : 1;

  return {
    id: patch.id,
    title: patch.title,
    passedRows: passed,
    totalRows: total,
    verified: passed === total && !sim.hasContention,
  };
}

/**
 * Trace backward from floating (X) or error (E) LEDs to find the root cause.
 */
export function traceRootCause(
  nodes: LogicNode[],
  edges: LogicEdge[]
): RootCauseResult {
  const activeEdges = edges.filter((e) => e.data?.diffStatus !== 'remove');
  const hasCarryBug =
    nodes.some((n) => n.id === 'fa1') &&
    nodes.some((n) => n.id === 'fa2') &&
    !activeEdges.some(
      (e) =>
        e.source === 'fa1' &&
        e.sourceHandle === 'cout' &&
        e.target === 'fa2' &&
        e.targetHandle === 'cin'
    );

  if (hasCarryBug) {
    const patch: CircuitPatch = {
      id: 'fix-fa1-fa2-carry',
      title: 'Restore FA1 → FA2 Carry Chain',
      explanation:
        'FA2.cin is floating (X), propagating X through S2, FA3.cin, S3, and COUT. Connecting FA1.cout → FA2.cin restores deterministic ripple-carry addition.',
      addEdges: [
        {
          id: 'e-c1-fa2-fix',
          source: 'fa1',
          sourceHandle: 'cout',
          target: 'fa2',
          targetHandle: 'cin',
          type: 'signal',
          data: { value: '1', diffStatus: 'add' },
        },
      ],
    };

    return {
      failingNodeIds: ['fa2', 'fa3', 'led-s2', 'led-s3', 'led-cout'],
      failingLabel: 'FA2.cin (floating X)',
      reason:
        'Carry chain broken: FA1.cout is not driving FA2.cin, leaving S2, S3, and COUT undefined (X).',
      tutorHints: [
        'Inspect LEDs showing X — trace backward to the earliest block with a floating input pin.',
        'Look at Full Adder FA2: its A and B pins are driven, but what about its Cin pin?',
        'In a ripple-carry adder, which output pin on FA1 should connect to FA2.cin?',
      ],
      proposedPatch: patch,
    };
  }

  // Generic check for any node/edge with forcedFault or floating/error pin
  const faultedEdge = activeEdges.find((e) => e.data?.forcedFault);
  if (faultedEdge) {
    return {
      failingNodeIds: [faultedEdge.source, faultedEdge.target],
      failingLabel: `${faultedEdge.source} → ${faultedEdge.target}`,
      reason: `Forced fault (${faultedEdge.data?.forcedFault}) active on wire ${faultedEdge.id}. Clearing it restores normal propagation.`,
      tutorHints: [
        'One of your wires currently has an active forced fault override.',
        `Check the highlighted wire between ${faultedEdge.source} and ${faultedEdge.target}.`,
        'Click the wire and select Clear Fault to verify normal output.',
      ],
      proposedPatch: null,
    };
  }

  const badNode = nodes.find((n) =>
    Object.values(n.data.pinValues ?? {}).some((v) => v === 'E' || v === 'X')
  );
  if (badNode) {
    return {
      failingNodeIds: [badNode.id],
      failingLabel: `${badNode.data.label} (${badNode.data.kind.toUpperCase()})`,
      reason: `Detected floating (X) or contention (E) pin on ${badNode.data.label}. Check its incoming connections.`,
      tutorHints: [
        `Start at ${badNode.data.label} — one or more pins are showing X or E.`,
        'Verify every input handle is driven by a single output pin (avoid two outputs on one input).',
        'Connect missing inputs or delete conflicting wires.',
      ],
      proposedPatch: null,
    };
  }

  return {
    failingNodeIds: [],
    failingLabel: 'All Signals Nominal',
    reason: 'No floating (X) or contention (E) states detected. Every evaluated pin is deterministic.',
    tutorHints: ['Circuit is currently clean — try "Inject Bug" to practice fault isolation!'],
    proposedPatch: null,
  };
}

/**
 * Live "What-If" & Blast-Radius Fault Engine.
 * Forces a single node or edge to a fault value, computes downstream delta,
 * and diffs the combinational truth table (returning ONLY rows where outputs flipped).
 */
export function runWhatIfFault(
  nodes: LogicNode[],
  edges: LogicEdge[],
  targetType: 'node' | 'edge',
  targetId: string,
  forcedValue: LogicValue,
  sequentialState: Record<string, SequentialState> = {}
): BlastRadiusResult {
  const baseSim = simulateCircuit(nodes, edges, sequentialState, false);

  const faultNodes = nodes.map((n) =>
    targetType === 'node' && n.id === targetId
      ? { ...n, data: { ...n.data, forcedFault: forcedValue } }
      : n
  );
  const faultEdges: LogicEdge[] = edges.map((e) =>
    targetType === 'edge' && e.id === targetId
      ? { ...e, data: { ...e.data, value: e.data?.value ?? 'X', forcedFault: forcedValue } }
      : e
  );

  const faultSim = simulateCircuit(faultNodes, faultEdges, sequentialState, false);

  const affectedNodeIds = new Set<string>();
  const affectedEdgeIds = new Set<string>();

  if (targetType === 'node') affectedNodeIds.add(targetId);
  if (targetType === 'edge') affectedEdgeIds.add(targetId);

  // Compare live pin values
  for (const baseNode of baseSim.nodes) {
    const fNode = faultSim.nodes.find((n) => n.id === baseNode.id);
    if (!fNode) continue;
    const keys = new Set([
      ...Object.keys(baseNode.data.pinValues ?? {}),
      ...Object.keys(fNode.data.pinValues ?? {}),
    ]);
    for (const k of keys) {
      if (baseNode.data.pinValues?.[k] !== fNode.data.pinValues?.[k]) {
        affectedNodeIds.add(baseNode.id);
        break;
      }
    }
    if (baseNode.data.busValue !== fNode.data.busValue) {
      affectedNodeIds.add(baseNode.id);
    }
  }

  for (const baseEdge of baseSim.edges) {
    const fEdge = faultSim.edges.find((e) => e.id === baseEdge.id);
    if (fEdge && baseEdge.data?.value !== fEdge.data?.value) {
      affectedEdgeIds.add(baseEdge.id);
    }
  }

  // Truth table diff (only changed rows)
  const baseTT = computeTruthTable(baseSim.nodes, baseSim.edges);
  const faultTT = computeTruthTable(faultSim.nodes, faultSim.edges);
  const flippedRows: TruthTableDiffRow[] = [];

  for (let i = 0; i < Math.min(baseTT.rows.length, faultTT.rows.length); i++) {
    const bRow: TruthTableRow = baseTT.rows[i];
    const fRow: TruthTableRow = faultTT.rows[i];
    const changedOutputs = baseTT.outputLabels.filter(
      (lbl) => bRow.outputs[lbl] !== fRow.outputs[lbl]
    );
    if (changedOutputs.length > 0) {
      flippedRows.push({
        inputs: bRow.inputs,
        before: bRow.outputs,
        after: fRow.outputs,
        changedOutputs,
      });
    }
  }

  const label =
    targetType === 'node'
      ? nodes.find((n) => n.id === targetId)?.data.label ?? targetId
      : (() => {
          const e = edges.find((ed) => ed.id === targetId);
          if (!e) return targetId;
          const sLbl = nodes.find((n) => n.id === e.source)?.data.label ?? e.source;
          const tLbl = nodes.find((n) => n.id === e.target)?.data.label ?? e.target;
          return `${sLbl} → ${tLbl}`;
        })();

  return {
    targetType,
    targetId,
    targetLabel: label,
    forcedValue,
    affectedNodeIds: Array.from(affectedNodeIds),
    affectedEdgeIds: Array.from(affectedEdgeIds),
    flippedRows,
    totalRows: baseTT.rows.length,
  };
}

/**
 * Intentionally injects a realistic single hardware bug for learning/debugging.
 */
export function injectRealisticBug(
  nodes: LogicNode[],
  edges: LogicEdge[]
): { nodes: LogicNode[]; edges: LogicEdge[]; description: string } {
  const candidates = nodes.filter((n) =>
    ['and', 'or', 'xor', 'nand', 'nor', 'xnor'].includes(n.data.kind)
  );
  if (candidates.length > 0) {
    const target = candidates[Math.floor(Math.random() * candidates.length)];
    const swapMap: Record<string, ComponentKind> = {
      and: 'or',
      or: 'and',
      xor: 'xnor',
      xnor: 'xor',
      nand: 'and',
      nor: 'or',
    };
    const nextKind = swapMap[target.data.kind] ?? 'or';
    return {
      nodes: nodes.map((n) =>
        n.id === target.id
          ? { ...n, data: { ...n.data, kind: nextKind } }
          : n
      ),
      edges,
      description: `Swapped gate ${target.data.label}: ${target.data.kind.toUpperCase()} → ${nextKind.toUpperCase()}.`,
    };
  }

  // Otherwise disconnect a signal edge (e.g. clock or carry)
  const removable = edges.filter((e) => e.data?.diffStatus !== 'remove');
  if (removable.length > 0) {
    const pick = removable[Math.floor(removable.length / 2)];
    const srcLbl = nodes.find((n) => n.id === pick.source)?.data.label ?? pick.source;
    const tgtLbl = nodes.find((n) => n.id === pick.target)?.data.label ?? pick.target;
    return {
      nodes,
      edges: edges.filter((e) => e.id !== pick.id),
      description: `Disconnected wire: ${srcLbl}.${pick.sourceHandle ?? 'out'} → ${tgtLbl}.${pick.targetHandle ?? 'in'}.`,
    };
  }

  return {
    nodes,
    edges,
    description: 'Not enough gates or wires to inject a fault.',
  };
}
