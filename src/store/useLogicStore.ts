'use client';

import { create } from 'zustand';
import {
  addEdge,
  type OnNodesChange,
  type OnEdgesChange,
  type OnConnect,
  type Connection,
} from '@xyflow/react';
import { COMPONENT_CATALOG } from '@/lib/components-catalog';
import {
  applyPatchInMemory,
  injectRealisticBug,
  runWhatIfFault,
  traceRootCause,
  verifyPatch,
  type BlastRadiusResult,
  type CircuitPatch,
  type RootCauseResult,
} from '@/lib/diff-engine';
import { JUDGE_PRESETS } from '@/lib/presets';
import {
  captureSnapshot,
  DEFAULT_RAM_TABLE,
  DEFAULT_ROM_TABLE,
  simulateCircuit,
  type SequentialState,
} from '@/lib/simulator';
import type {
  AgentMode,
  CircuitDiffSummary,
  ClockSnapshot,
  ComponentKind,
  CustomICDefinition,
  LogicEdge,
  LogicNode,
  LogicValue,
  PendingWireSource,
  PresetId,
  RightDockTab,
  ThemePreference,
} from '@/types/circuit';

let nodeCounter = 200;

function loadPresetInitial(presetId: PresetId) {
  const preset = JUDGE_PRESETS[presetId];
  const sim = simulateCircuit(preset.nodes, preset.edges, {}, false);
  const initialSnap = captureSnapshot(0, sim.nodes, sim.edges, sim.sequentialState);
  return {
    nodes: sim.nodes,
    edges: sim.edges,
    sequentialState: sim.sequentialState,
    snapshots: [initialSnap],
    simStatus: {
      hasContention: sim.hasContention,
      hasFloating: sim.hasFloating,
      hasCycle: sim.hasCycle,
    },
  };
}

const INIT = loadPresetInitial('broken-adder');
const STORAGE_KEY = 'logicdiff-workspace-v1';

interface GraphHistoryEntry {
  nodes: LogicNode[];
  edges: LogicEdge[];
}

function saveToLocalStorage(state: {
  nodes: LogicNode[];
  edges: LogicEdge[];
  activePreset: PresetId;
  theme: ThemePreference;
  agentMode: AgentMode;
}) {
  if (typeof window === 'undefined') return;
  try {
    const payload = JSON.stringify({
      nodes: state.nodes,
      edges: state.edges,
      activePreset: state.activePreset,
      theme: state.theme,
      agentMode: state.agentMode,
      savedAt: Date.now(),
    });
    window.localStorage.setItem(STORAGE_KEY, payload);
  } catch {
    // Ignore quota / privacy mode errors
  }
}

export interface LogicStoreState {
  // Canvas graph
  nodes: LogicNode[];
  edges: LogicEdge[];
  onNodesChange: OnNodesChange<LogicNode>;
  onEdgesChange: OnEdgesChange<LogicEdge>;
  onConnect: OnConnect;

  // Simulator internals & status flags
  sequentialState: Record<string, SequentialState>;
  simStatus: {
    hasContention: boolean;
    hasFloating: boolean;
    hasCycle: boolean;
  };
  runSimulation: (tickEdge?: boolean) => void;

  // Clock Time-Travel snapshots
  snapshots: ClockSnapshot[];
  activeSnapshotCycle: number | null;
  clockCycle: number;
  clockPlaying: boolean;
  stepClock: () => void;
  stepBackClock: () => void;
  toggleClockPlay: () => void;
  resetClock: () => void;
  rewindToCycle: (cycle: number) => void;

  // Undo / Redo & persistence
  historyPast: GraphHistoryEntry[];
  historyFuture: GraphHistoryEntry[];
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  hydrateFromStorage: () => void;
  clearCanvas: () => void;
  minimapOpen: boolean;
  setMinimapOpen: (open: boolean) => void;

  // Phase 3 Differentiator Engines
  activeDiff: CircuitDiffSummary | null;
  pendingPatch: CircuitPatch | null;
  preDiffSnapshot: { nodes: LogicNode[]; edges: LogicEdge[] } | null;
  rootCause: RootCauseResult | null;
  tutorHintIndex: number;
  blastResult: BlastRadiusResult | null;
  lastInjectedBug: string | null;
  runRootCauseTrace: () => void;
  revealNextTutorHint: () => void;
  acceptDiff: () => void;
  rejectDiff: () => void;
  runWhatIf: (targetType: 'node' | 'edge', targetId: string, forcedValue: LogicValue) => void;
  clearWhatIf: () => void;
  injectBug: () => void;
  previewDiffPatch: (patch: CircuitPatch) => CircuitDiffSummary;
  focusNodeIds: (nodeIds: string[]) => void;
  focusNonce: number;
  buildTemplateCircuit: (template: 'half_adder' | 'full_adder' | 'xor_gate') => void;

  // UI Chrome
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  agentMode: AgentMode;
  setAgentMode: (mode: AgentMode) => void;
  activePreset: PresetId;
  setActivePreset: (preset: PresetId) => void;
  leftRailOpen: boolean;
  setLeftRailOpen: (open: boolean) => void;
  rightDockOpen: boolean;
  setRightDockOpen: (open: boolean) => void;
  rightDockTab: RightDockTab;
  setRightDockTab: (tab: RightDockTab) => void;
  bottomDrawerOpen: boolean;
  setBottomDrawerOpen: (open: boolean) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  mobileSheet: 'none' | 'components' | 'agent';
  setMobileSheet: (sheet: 'none' | 'components' | 'agent') => void;

  // Tap-to-Wire (touch/mobile friendly)
  pendingWireSource: PendingWireSource | null;
  handlePinTap: (nodeId: string, handleId: string, direction: 'input' | 'output') => void;
  clearPendingWire: () => void;

  // Node editing actions
  addComponentNode: (kind: ComponentKind, position?: { x: number; y: number }) => void;
  toggleSwitchNode: (nodeId: string) => void;
  updateNodeLabel: (nodeId: string, label: string) => void;
  updateNodeBusValue: (nodeId: string, busValue: number) => void;
  updateMemoryByte: (nodeId: string, addr: number, byteValue: number) => void;
  rotateNode: (nodeId: string) => void;
  duplicateNode: (nodeId: string) => void;
  deleteNode: (nodeId: string) => void;
  // Clipboard, Sketch modal & Custom ICs
  clipboard: { nodes: LogicNode[]; edges: LogicEdge[] } | null;
  copySelection: () => void;
  pasteClipboard: () => void;
  customICs: CustomICDefinition[];
  packageSelectionAsIC: (name: string) => void;
  sketchModalOpen: boolean;
  setSketchModalOpen: (open: boolean) => void;

  // Universal Signal Scope & Logic Analyzer
  watchedNodeIds: string[];
  watchedEdgeIds: string[];
  toggleWatchNode: (nodeId: string) => void;
  toggleWatchEdge: (edgeId: string) => void;
  logicFamily: '3.3V' | '5.0V';
  setLogicFamily: (family: '3.3V' | '5.0V') => void;
  sweepInputs: () => void;
  pendingAgentPrompt: string | null;
  askAgentWithPrompt: (prompt: string) => void;
  clearPendingAgentPrompt: () => void;

  // Inspector
  explainNodeId: string | null;
  setExplainNodeId: (nodeId: string | null) => void;

  // Toast / status feedback
  statusMessage: string | null;
  setStatusMessage: (msg: string | null) => void;
}

export const useLogicStore = create<LogicStoreState>((set, get) => ({
  nodes: INIT.nodes,
  edges: INIT.edges,
  sequentialState: INIT.sequentialState,
  simStatus: INIT.simStatus,
  snapshots: INIT.snapshots,
  activeSnapshotCycle: null,
  historyPast: [],
  historyFuture: [],
  minimapOpen: false,
  focusNonce: 0,
  clipboard: null,
  customICs: [],
  sketchModalOpen: false,
  watchedNodeIds: [],
  watchedEdgeIds: [],
  logicFamily: '3.3V',
  pendingAgentPrompt: null,

  activeDiff: null,
  pendingPatch: null,
  preDiffSnapshot: null,
  rootCause: null,
  tutorHintIndex: 0,
  blastResult: null,
  lastInjectedBug: null,

  onNodesChange: (changes) => {
    const nextNodes = changes.applyTo(get().nodes);
    const hasRemove = changes.toArray().some((c) => c.type === 'remove');
    if (hasRemove) {
      const sim = simulateCircuit(nextNodes, get().edges, get().sequentialState, false);
      set({
        nodes: sim.nodes,
        edges: sim.edges,
        sequentialState: sim.sequentialState,
        simStatus: {
          hasContention: sim.hasContention,
          hasFloating: sim.hasFloating,
          hasCycle: sim.hasCycle,
        },
      });
    } else {
      set({ nodes: nextNodes });
    }
  },

  onEdgesChange: (changes) => {
    const nextEdges = changes.applyTo(get().edges);
    const sim = simulateCircuit(get().nodes, nextEdges, get().sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
    });
  },

  onConnect: (connection: Connection) => {
    if (!connection.source || !connection.target) return;
    get().pushHistory();
    const newEdge: LogicEdge = {
      id: `e-${connection.source}-${connection.sourceHandle ?? 'o'}-${connection.target}-${connection.targetHandle ?? 'i'}-${Date.now()}`,
      source: connection.source,
      sourceHandle: connection.sourceHandle,
      target: connection.target,
      targetHandle: connection.targetHandle,
      type: 'signal',
      data: { value: 'X' },
    };
    const nextEdges = addEdge<LogicEdge>(newEdge, get().edges);
    const sim = simulateCircuit(get().nodes, nextEdges, get().sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
    });
    saveToLocalStorage(get());
  },

  runSimulation: (tickEdge = false) => {
    const sim = simulateCircuit(get().nodes, get().edges, get().sequentialState, tickEdge);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
    });
  },

  clockCycle: 0,
  clockPlaying: false,

  stepClock: () => {
    const nextCycle = get().clockCycle + 1;
    const toggledNodes = get().nodes.map((n) => {
      if (n.data.kind !== 'clock') return n;
      const nextClk: LogicValue = n.data.value === '1' ? '0' : '1';
      return {
        ...n,
        data: {
          ...n.data,
          value: nextClk,
          pinValues: { ...n.data.pinValues, out: nextClk },
        },
      };
    });

    const sim = simulateCircuit(toggledNodes, get().edges, get().sequentialState, true);
    const snap = captureSnapshot(nextCycle, sim.nodes, sim.edges, sim.sequentialState);
    const trimmed = [...get().snapshots, snap].slice(-32);

    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      clockCycle: nextCycle,
      activeSnapshotCycle: null,
      snapshots: trimmed,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
    });
  },

  stepBackClock: () => {
    const { activeSnapshotCycle, clockCycle, snapshots } = get();
    const current = activeSnapshotCycle ?? clockCycle;
    const prevSnaps = snapshots.filter((s) => s.cycle < current);
    if (prevSnaps.length === 0) return;
    get().rewindToCycle(prevSnaps[prevSnaps.length - 1].cycle);
  },

  pushHistory: () => {
    const { nodes, edges, historyPast } = get();
    const entry: GraphHistoryEntry = {
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    };
    set({
      historyPast: [...historyPast, entry].slice(-25),
      historyFuture: [],
    });
  },

  undo: () => {
    const { historyPast, historyFuture, nodes, edges, sequentialState } = get();
    if (historyPast.length === 0) return;
    const prev = historyPast[historyPast.length - 1];
    const currentEntry: GraphHistoryEntry = {
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    };
    const sim = simulateCircuit(prev.nodes, prev.edges, sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      historyPast: historyPast.slice(0, -1),
      historyFuture: [currentEntry, ...historyFuture].slice(0, 25),
      statusMessage: 'Undo applied',
    });
    saveToLocalStorage(get());
  },

  redo: () => {
    const { historyPast, historyFuture, nodes, edges, sequentialState } = get();
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    const currentEntry: GraphHistoryEntry = {
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    };
    const sim = simulateCircuit(next.nodes, next.edges, sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      historyPast: [...historyPast, currentEntry].slice(-25),
      historyFuture: historyFuture.slice(1),
      statusMessage: 'Redo applied',
    });
    saveToLocalStorage(get());
  },

  hydrateFromStorage: () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        nodes?: LogicNode[];
        edges?: LogicEdge[];
        activePreset?: PresetId;
        theme?: ThemePreference;
        agentMode?: AgentMode;
      };
      if (Array.isArray(saved.nodes) && saved.nodes.length > 0 && Array.isArray(saved.edges)) {
        const sim = simulateCircuit(saved.nodes, saved.edges, {}, false);
        set({
          nodes: sim.nodes,
          edges: sim.edges,
          sequentialState: sim.sequentialState,
          activePreset: saved.activePreset ?? get().activePreset,
          theme: saved.theme ?? get().theme,
          agentMode: saved.agentMode ?? get().agentMode,
          simStatus: {
            hasContention: sim.hasContention,
            hasFloating: sim.hasFloating,
            hasCycle: sim.hasCycle,
          },
        });
      }
    } catch {
      // Ignore corrupt localStorage payload
    }
  },

  clearCanvas: () => {
    get().pushHistory();
    set({
      nodes: [],
      edges: [],
      sequentialState: {},
      snapshots: [],
      clockCycle: 0,
      clockPlaying: false,
      activeSnapshotCycle: null,
      activeDiff: null,
      pendingPatch: null,
      rootCause: null,
      blastResult: null,
      lastInjectedBug: null,
      simStatus: { hasContention: false, hasFloating: false, hasCycle: false },
      statusMessage: 'Started new blank circuit',
    });
    saveToLocalStorage(get());
  },

  setMinimapOpen: (minimapOpen) => set({ minimapOpen }),

  toggleClockPlay: () => set((s) => ({ clockPlaying: !s.clockPlaying })),

  resetClock: () => {
    const preset = get().activePreset;
    const loaded = loadPresetInitial(preset);
    set({
      nodes: loaded.nodes,
      edges: loaded.edges,
      sequentialState: loaded.sequentialState,
      snapshots: loaded.snapshots,
      simStatus: loaded.simStatus,
      clockCycle: 0,
      clockPlaying: false,
      activeSnapshotCycle: null,
      activeDiff: null,
      pendingPatch: null,
      preDiffSnapshot: null,
      rootCause: null,
      blastResult: null,
      lastInjectedBug: null,
      statusMessage: `Reset ${JUDGE_PRESETS[preset].title} to T=0`,
    });
  },

  rewindToCycle: (cycle) => {
    const snap = get().snapshots.find((s) => s.cycle === cycle);
    if (!snap) return;

    const rewoundNodes = get().nodes.map((n) => {
      const savedPins = snap.nodeValues[n.id];
      const savedBus = snap.nodeBusValues?.[n.id];
      const savedVal =
        n.data.kind === 'switch' || n.data.kind === 'clock'
          ? savedPins?.out ?? n.data.value
          : n.data.value;
      return {
        ...n,
        data: {
          ...n.data,
          value: savedVal,
          pinValues: savedPins ? { ...savedPins } : n.data.pinValues,
          busValue: savedBus !== undefined ? savedBus : n.data.busValue,
        },
      };
    });

    const rewoundEdges = get().edges.map((e) => {
      const srcPins = snap.nodeValues[e.source];
      const val = srcPins?.[e.sourceHandle ?? 'out'] ?? 'X';
      return { ...e, data: { ...e.data, value: val } };
    });

    set({
      nodes: rewoundNodes,
      edges: rewoundEdges,
      clockPlaying: false,
      activeSnapshotCycle: cycle,
      sequentialState: (snap.sequentialState as Record<string, SequentialState>) ?? get().sequentialState,
      statusMessage: `Rewound canvas to cycle T=${cycle}`,
    });
  },

  runRootCauseTrace: () => {
    const { nodes, edges, agentMode, sequentialState } = get();
    // Clean any previous ghost overlay before tracing
    const cleanNodes = nodes.map((n) => ({
      ...n,
      data: { ...n.data, diffStatus: undefined, blastRadius: false },
    }));
    const cleanEdges = edges
      .filter((e) => e.data?.diffStatus !== 'add')
      .map((e) => ({
        ...e,
        data: { ...e.data, value: e.data?.value ?? 'X', diffStatus: undefined, blastRadius: false },
      }));

    const trace = traceRootCause(cleanNodes, cleanEdges);

    if (agentMode === 'tutor') {
      // Never auto-fix in Tutor mode — spotlight diverging gate in warm amber
      const spotSet = new Set(trace.failingNodeIds);
      set({
        nodes: cleanNodes.map((n) => ({
          ...n,
          data: { ...n.data, blastRadius: spotSet.has(n.id) },
        })),
        edges: cleanEdges,
        rootCause: trace,
        tutorHintIndex: 0,
        activeDiff: null,
        pendingPatch: null,
        preDiffSnapshot: null,
        rightDockOpen: true,
        rightDockTab: 'agent',
        statusMessage: `Tutor spotlighted: ${trace.failingLabel}`,
      });
      return;
    }

    // Co-Engineer mode: verify proposed patch in memory before showing Accept/Reject
    if (trace.proposedPatch) {
      const summary = verifyPatch(cleanNodes, cleanEdges, trace.proposedPatch, sequentialState);
      const removeSet = new Set(trace.proposedPatch.removeEdgeIds ?? []);

      const ghostEdges: LogicEdge[] = [
        ...cleanEdges.map((e) =>
          removeSet.has(e.id)
            ? { ...e, data: { ...e.data, value: e.data?.value ?? 'X', diffStatus: 'remove' as const } }
            : e
        ),
        ...(trace.proposedPatch.addEdges ?? []).map((e) => ({
          ...e,
          data: { ...e.data, value: '1' as LogicValue, diffStatus: 'add' as const },
        })),
      ];

      set({
        preDiffSnapshot: { nodes: cleanNodes, edges: cleanEdges },
        pendingPatch: trace.proposedPatch,
        activeDiff: summary,
        rootCause: trace,
        nodes: cleanNodes,
        edges: ghostEdges,
        rightDockOpen: true,
        rightDockTab: 'agent',
        statusMessage: `Verified diff ready: ${summary.passedRows}/${summary.totalRows} pass`,
      });
    } else {
      const spotSet = new Set(trace.failingNodeIds);
      set({
        nodes: cleanNodes.map((n) => ({
          ...n,
          data: { ...n.data, blastRadius: spotSet.has(n.id) },
        })),
        edges: cleanEdges,
        rootCause: trace,
        activeDiff: null,
        pendingPatch: null,
        rightDockOpen: true,
        rightDockTab: 'agent',
        statusMessage: trace.failingLabel,
      });
    }
  },

  revealNextTutorHint: () => {
    const trace = get().rootCause;
    if (!trace) return;
    const next = Math.min(get().tutorHintIndex + 1, trace.tutorHints.length - 1);
    set({ tutorHintIndex: next });
  },

  acceptDiff: () => {
    const { preDiffSnapshot, pendingPatch, sequentialState } = get();
    if (!preDiffSnapshot || !pendingPatch) {
      set({ activeDiff: null });
      return;
    }
    const patched = applyPatchInMemory(preDiffSnapshot.nodes, preDiffSnapshot.edges, pendingPatch);
    const sim = simulateCircuit(patched.nodes, patched.edges, sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
      activeDiff: null,
      pendingPatch: null,
      preDiffSnapshot: null,
      rootCause: null,
      lastInjectedBug: null,
      statusMessage: `Applied verified diff: ${pendingPatch.title}`,
    });
  },

  rejectDiff: () => {
    const { preDiffSnapshot } = get();
    if (preDiffSnapshot) {
      set({
        nodes: preDiffSnapshot.nodes,
        edges: preDiffSnapshot.edges,
      });
    }
    set({
      activeDiff: null,
      pendingPatch: null,
      preDiffSnapshot: null,
      statusMessage: 'Diff rejected — reverted circuit',
    });
  },

  runWhatIf: (targetType, targetId, forcedValue) => {
    const { nodes, edges, sequentialState } = get();
    const res = runWhatIfFault(nodes, edges, targetType, targetId, forcedValue, sequentialState);
    const nodeSet = new Set(res.affectedNodeIds);
    const edgeSet = new Set(res.affectedEdgeIds);

    const faultedNodes = nodes.map((n) => ({
      ...n,
      data: {
        ...n.data,
        forcedFault: targetType === 'node' && n.id === targetId ? forcedValue : n.data.forcedFault,
        blastRadius: nodeSet.has(n.id),
      },
    }));
    const faultedEdges = edges.map((e) => ({
      ...e,
      data: {
        ...e.data,
        value: e.data?.value ?? 'X',
        forcedFault: targetType === 'edge' && e.id === targetId ? forcedValue : e.data?.forcedFault,
        blastRadius: edgeSet.has(e.id),
      },
    }));

    const sim = simulateCircuit(faultedNodes, faultedEdges, sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      blastResult: res,
      rightDockOpen: true,
      rightDockTab: 'truth-table',
      statusMessage: `What-If (${res.targetLabel} = ${forcedValue}): ${res.flippedRows.length} rows flipped`,
    });
  },

  clearWhatIf: () => {
    const cleanNodes = get().nodes.map((n) => ({
      ...n,
      data: { ...n.data, forcedFault: null, blastRadius: false },
    }));
    const cleanEdges = get().edges.map((e) => ({
      ...e,
      data: { ...e.data, value: e.data?.value ?? 'X', forcedFault: null, blastRadius: false },
    }));
    const sim = simulateCircuit(cleanNodes, cleanEdges, get().sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      blastResult: null,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
      statusMessage: 'Cleared forced fault & blast radius',
    });
  },

  injectBug: () => {
    const injected = injectRealisticBug(get().nodes, get().edges);
    const sim = simulateCircuit(injected.nodes, injected.edges, get().sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
      lastInjectedBug: injected.description,
      activeDiff: null,
      pendingPatch: null,
      blastResult: null,
      rightDockOpen: true,
      rightDockTab: 'agent',
      statusMessage: `Bug injected: ${injected.description}`,
    });
  },

  previewDiffPatch: (patch) => {
    const { nodes, edges, sequentialState } = get();
    const cleanNodes = nodes.map((n) => ({
      ...n,
      data: { ...n.data, diffStatus: undefined, blastRadius: false },
    }));
    const cleanEdges = edges
      .filter((e) => e.data?.diffStatus !== 'add')
      .map((e) => ({
        ...e,
        data: { ...e.data, value: e.data?.value ?? 'X', diffStatus: undefined, blastRadius: false },
      }));

    const summary = verifyPatch(cleanNodes, cleanEdges, patch, sequentialState);
    const removeSet = new Set(patch.removeEdgeIds ?? []);
    const ghostEdges: LogicEdge[] = [
      ...cleanEdges.map((e) =>
        removeSet.has(e.id)
          ? { ...e, data: { ...e.data, value: e.data?.value ?? 'X', diffStatus: 'remove' as const } }
          : e
      ),
      ...(patch.addEdges ?? []).map((e) => ({
        ...e,
        data: { ...e.data, value: '1' as LogicValue, diffStatus: 'add' as const },
      })),
    ];

    set({
      preDiffSnapshot: { nodes: cleanNodes, edges: cleanEdges },
      pendingPatch: patch,
      activeDiff: summary,
      nodes: cleanNodes,
      edges: ghostEdges,
      statusMessage: `Previewing diff (${summary.passedRows}/${summary.totalRows} pass)`,
    });
    return summary;
  },

  focusNodeIds: (nodeIds) => {
    const setIds = new Set(nodeIds);
    set((s) => ({
      nodes: s.nodes.map((n) => ({
        ...n,
        selected: setIds.has(n.id),
        data: { ...n.data, blastRadius: setIds.has(n.id) },
      })),
      focusNonce: s.focusNonce + 1,
      statusMessage: nodeIds.length > 0 ? `Focused ${nodeIds.join(', ')}` : null,
    }));
  },

  buildTemplateCircuit: (template) => {
    get().pushHistory();
    let rawNodes: LogicNode[] = [];
    let rawEdges: LogicEdge[] = [];

    if (template === 'half_adder') {
      rawNodes = [
        { id: 'ha-a', type: 'gate', position: { x: 80, y: 100 }, data: { kind: 'switch', label: 'A', rotation: 0, value: '1', pinValues: { out: '1' } } },
        { id: 'ha-b', type: 'gate', position: { x: 80, y: 200 }, data: { kind: 'switch', label: 'B', rotation: 0, value: '0', pinValues: { out: '0' } } },
        { id: 'ha-xor', type: 'gate', position: { x: 260, y: 92 }, data: { kind: 'xor', label: 'XOR1', rotation: 0, pinValues: {} } },
        { id: 'ha-and', type: 'gate', position: { x: 260, y: 196 }, data: { kind: 'and', label: 'AND1', rotation: 0, pinValues: {} } },
        { id: 'ha-sum', type: 'gate', position: { x: 460, y: 96 }, data: { kind: 'led', label: 'SUM', rotation: 0, pinValues: {} } },
        { id: 'ha-cout', type: 'gate', position: { x: 460, y: 200 }, data: { kind: 'led', label: 'COUT', rotation: 0, pinValues: {} } },
      ];
      rawEdges = [
        { id: 'eha-1', source: 'ha-a', sourceHandle: 'out', target: 'ha-xor', targetHandle: 'a', type: 'signal', data: { value: '1' } },
        { id: 'eha-2', source: 'ha-b', sourceHandle: 'out', target: 'ha-xor', targetHandle: 'b', type: 'signal', data: { value: '0' } },
        { id: 'eha-3', source: 'ha-a', sourceHandle: 'out', target: 'ha-and', targetHandle: 'a', type: 'signal', data: { value: '1' } },
        { id: 'eha-4', source: 'ha-b', sourceHandle: 'out', target: 'ha-and', targetHandle: 'b', type: 'signal', data: { value: '0' } },
        { id: 'eha-5', source: 'ha-xor', sourceHandle: 'out', target: 'ha-sum', targetHandle: 'in', type: 'signal', data: { value: '1' } },
        { id: 'eha-6', source: 'ha-and', sourceHandle: 'out', target: 'ha-cout', targetHandle: 'in', type: 'signal', data: { value: '0' } },
      ];
    } else if (template === 'full_adder') {
      rawNodes = [
        { id: 'fb-a', type: 'gate', position: { x: 80, y: 80 }, data: { kind: 'switch', label: 'A', rotation: 0, value: '1', pinValues: { out: '1' } } },
        { id: 'fb-b', type: 'gate', position: { x: 80, y: 160 }, data: { kind: 'switch', label: 'B', rotation: 0, value: '1', pinValues: { out: '1' } } },
        { id: 'fb-c', type: 'gate', position: { x: 80, y: 240 }, data: { kind: 'switch', label: 'CIN', rotation: 0, value: '0', pinValues: { out: '0' } } },
        { id: 'fb-fa', type: 'gate', position: { x: 270, y: 130 }, data: { kind: 'full_adder', label: 'FA0', rotation: 0, pinValues: {} } },
        { id: 'fb-s', type: 'gate', position: { x: 470, y: 118 }, data: { kind: 'led', label: 'SUM', rotation: 0, pinValues: {} } },
        { id: 'fb-co', type: 'gate', position: { x: 470, y: 205 }, data: { kind: 'led', label: 'COUT', rotation: 0, pinValues: {} } },
      ];
      rawEdges = [
        { id: 'efb-1', source: 'fb-a', sourceHandle: 'out', target: 'fb-fa', targetHandle: 'a', type: 'signal', data: { value: '1' } },
        { id: 'efb-2', source: 'fb-b', sourceHandle: 'out', target: 'fb-fa', targetHandle: 'b', type: 'signal', data: { value: '1' } },
        { id: 'efb-3', source: 'fb-c', sourceHandle: 'out', target: 'fb-fa', targetHandle: 'cin', type: 'signal', data: { value: '0' } },
        { id: 'efb-4', source: 'fb-fa', sourceHandle: 'sum', target: 'fb-s', targetHandle: 'in', type: 'signal', data: { value: '0' } },
        { id: 'efb-5', source: 'fb-fa', sourceHandle: 'cout', target: 'fb-co', targetHandle: 'in', type: 'signal', data: { value: '1' } },
      ];
    } else {
      rawNodes = [
        { id: 'x-a', type: 'gate', position: { x: 100, y: 110 }, data: { kind: 'switch', label: 'A', rotation: 0, value: '1', pinValues: { out: '1' } } },
        { id: 'x-b', type: 'gate', position: { x: 100, y: 200 }, data: { kind: 'switch', label: 'B', rotation: 0, value: '0', pinValues: { out: '0' } } },
        { id: 'x-g', type: 'gate', position: { x: 280, y: 145 }, data: { kind: 'xor', label: 'XOR1', rotation: 0, pinValues: {} } },
        { id: 'x-y', type: 'gate', position: { x: 470, y: 150 }, data: { kind: 'led', label: 'Y', rotation: 0, pinValues: {} } },
      ];
      rawEdges = [
        { id: 'ex-1', source: 'x-a', sourceHandle: 'out', target: 'x-g', targetHandle: 'a', type: 'signal', data: { value: '1' } },
        { id: 'ex-2', source: 'x-b', sourceHandle: 'out', target: 'x-g', targetHandle: 'b', type: 'signal', data: { value: '0' } },
        { id: 'ex-3', source: 'x-g', sourceHandle: 'out', target: 'x-y', targetHandle: 'in', type: 'signal', data: { value: '1' } },
      ];
    }

    const sim = simulateCircuit(rawNodes, rawEdges, {}, false);
    set((s) => ({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
      activeDiff: null,
      pendingPatch: null,
      blastResult: null,
      lastInjectedBug: null,
      focusNonce: s.focusNonce + 1,
      statusMessage: `Built ${template.replace('_', ' ')} on canvas`,
    }));
    saveToLocalStorage(get());
  },

  theme: 'light',
  setTheme: (theme) => set({ theme }),

  agentMode: 'co-engineer',
  setAgentMode: (agentMode) => set({ agentMode }),

  activePreset: 'broken-adder',
  setActivePreset: (presetId) => {
    if (presetId === 'sample-sketch') {
      set({ sketchModalOpen: true });
      return;
    }
    const loaded = loadPresetInitial(presetId);
    const meta = JUDGE_PRESETS[presetId];
    set({
      activePreset: presetId,
      nodes: loaded.nodes,
      edges: loaded.edges,
      sequentialState: loaded.sequentialState,
      snapshots: loaded.snapshots,
      simStatus: loaded.simStatus,
      clockCycle: 0,
      clockPlaying: false,
      activeSnapshotCycle: null,
      bottomDrawerOpen: presetId === 'live-cpu' ? true : get().bottomDrawerOpen,
      activeDiff: null,
      pendingPatch: null,
      preDiffSnapshot: null,
      rootCause: null,
      blastResult: null,
      lastInjectedBug: null,
      explainNodeId: null,
      statusMessage: `Loaded ${meta.title}`,
    });
  },

  leftRailOpen: true,
  setLeftRailOpen: (leftRailOpen) => set({ leftRailOpen }),

  rightDockOpen: true,
  setRightDockOpen: (rightDockOpen) => set({ rightDockOpen }),

  rightDockTab: 'agent',
  setRightDockTab: (rightDockTab) => set({ rightDockTab }),

  bottomDrawerOpen: false,
  setBottomDrawerOpen: (bottomDrawerOpen) => set({ bottomDrawerOpen }),

  commandPaletteOpen: false,
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),

  mobileSheet: 'none',
  setMobileSheet: (mobileSheet) => set({ mobileSheet }),

  pendingWireSource: null,
  handlePinTap: (nodeId, handleId, direction) => {
    const pending = get().pendingWireSource;
    if (!pending) {
      set({
        pendingWireSource: { nodeId, handleId, direction },
        statusMessage: 'Tap a compatible pin to finish wiring',
      });
      return;
    }
    if (pending.nodeId === nodeId && pending.handleId === handleId) {
      set({ pendingWireSource: null, statusMessage: null });
      return;
    }
    if (pending.direction === direction) {
      set({
        pendingWireSource: { nodeId, handleId, direction },
        statusMessage: 'Switched start pin — tap opposite direction pin',
      });
      return;
    }
    const source = direction === 'output' ? { nodeId, handleId } : pending;
    const target = direction === 'input' ? { nodeId, handleId } : pending;
    get().onConnect({
      source: source.nodeId,
      sourceHandle: source.handleId,
      target: target.nodeId,
      targetHandle: target.handleId,
    });
    set({ pendingWireSource: null, statusMessage: 'Wire connected' });
  },
  clearPendingWire: () => set({ pendingWireSource: null }),

  addComponentNode: (kind, position) => {
    get().pushHistory();
    const spec = COMPONENT_CATALOG[kind];
    nodeCounter += 1;
    const id = `${kind}-${nodeCounter}`;
    const existingCount = get().nodes.length;
    const defaultPos = position ?? {
      x: 240 + (existingCount % 5) * 32,
      y: 160 + (existingCount % 4) * 32,
    };
    const pinValues: Record<string, LogicValue> = {};
    for (const p of [...spec.inputs, ...spec.outputs]) {
      pinValues[p.id] = 'X';
    }
    if (spec.kind === 'switch' || spec.kind === 'clock') {
      pinValues.out = '0';
    }
    const newNode: LogicNode = {
      id,
      type: 'gate',
      position: defaultPos,
      data: {
        kind,
        label: `${spec.shortName}${nodeCounter % 100}`,
        rotation: 0,
        value: spec.kind === 'switch' || spec.kind === 'clock' ? '0' : undefined,
        pinValues,
      },
    };
    const sim = simulateCircuit([...get().nodes, newNode], get().edges, get().sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
      mobileSheet: 'none',
      statusMessage: `Placed ${spec.name}`,
    });
    saveToLocalStorage(get());
  },

  toggleSwitchNode: (nodeId) => {
    const nextNodes = get().nodes.map((n) => {
      if (n.id !== nodeId) return n;
      const nextVal: LogicValue = n.data.value === '1' ? '0' : '1';
      return {
        ...n,
        data: {
          ...n.data,
          value: nextVal,
          pinValues: { ...n.data.pinValues, out: nextVal },
        },
      };
    });
    const sim = simulateCircuit(nextNodes, get().edges, get().sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      activeSnapshotCycle: null,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
    });
  },

  updateNodeLabel: (nodeId, label) => {
    set({
      nodes: get().nodes.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, label: label.slice(0, 16) } } : n
      ),
    });
    saveToLocalStorage(get());
  },

  updateNodeBusValue: (nodeId, busValue) => {
    const clamped = Math.max(0, Math.min(255, Math.floor(busValue) || 0));
    const nextNodes = get().nodes.map((n) =>
      n.id === nodeId ? { ...n, data: { ...n.data, busValue: clamped } } : n
    );
    const sim = simulateCircuit(nextNodes, get().edges, get().sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
    });
    saveToLocalStorage(get());
  },

  updateMemoryByte: (nodeId, addr, byteValue) => {
    const idx = Math.max(0, Math.min(15, addr));
    const val = Math.max(0, Math.min(255, Math.floor(byteValue) || 0));
    const node = get().nodes.find((n) => n.id === nodeId);
    const defaultMem = node?.data.kind === 'rom' ? DEFAULT_ROM_TABLE : DEFAULT_RAM_TABLE;
    const prevSeq = get().sequentialState;
    const existing = prevSeq[nodeId]?.ram ? [...prevSeq[nodeId].ram!] : [...defaultMem];
    existing[idx] = val;
    const nextSeq: Record<string, SequentialState> = {
      ...prevSeq,
      [nodeId]: { ...prevSeq[nodeId], ram: existing },
    };
    const sim = simulateCircuit(get().nodes, get().edges, nextSeq, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      statusMessage: `Updated ${node?.data.label ?? 'MEM'}[0x${idx.toString(16).toUpperCase()}] = 0x${val.toString(16).toUpperCase().padStart(2, '0')}`,
    });
  },

  copySelection: () => {
    const selected = get().nodes.filter((n) => n.selected);
    if (selected.length === 0) return;
    const idSet = new Set(selected.map((n) => n.id));
    const internalEdges = get().edges.filter((e) => idSet.has(e.source) && idSet.has(e.target));
    set({
      clipboard: {
        nodes: JSON.parse(JSON.stringify(selected)),
        edges: JSON.parse(JSON.stringify(internalEdges)),
      },
      statusMessage: `Copied ${selected.length} component${selected.length === 1 ? '' : 's'}`,
    });
  },

  pasteClipboard: () => {
    const clip = get().clipboard;
    if (!clip || clip.nodes.length === 0) return;
    get().pushHistory();
    const idMap = new Map<string, string>();
    const suffix = Date.now().toString(36).slice(-4);
    const newNodes: LogicNode[] = clip.nodes.map((n) => {
      const nextId = `${n.id}-p${suffix}`;
      idMap.set(n.id, nextId);
      return {
        ...n,
        id: nextId,
        selected: true,
        position: { x: n.position.x + 36, y: n.position.y + 36 },
        data: { ...n.data, label: `${n.data.label}_p` },
      };
    });
    const newEdges: LogicEdge[] = clip.edges
      .map((e) => {
        const s = idMap.get(e.source);
        const t = idMap.get(e.target);
        if (!s || !t) return null;
        return {
          ...e,
          id: `${e.id}-p${suffix}`,
          source: s,
          target: t,
        };
      })
      .filter(Boolean) as LogicEdge[];

    const existingDeselected = get().nodes.map((n) => ({ ...n, selected: false }));
    const sim = simulateCircuit(
      [...existingDeselected, ...newNodes],
      [...get().edges, ...newEdges],
      get().sequentialState,
      false
    );
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      statusMessage: `Pasted ${newNodes.length} component${newNodes.length === 1 ? '' : 's'}`,
    });
    saveToLocalStorage(get());
  },

  packageSelectionAsIC: (name) => {
    const selected = get().nodes.filter((n) => n.selected);
    if (selected.length < 2) {
      set({ statusMessage: 'Select 2 or more components to package as a Custom IC' });
      return;
    }
    const idSet = new Set(selected.map((n) => n.id));
    const internalEdges = get().edges.filter((e) => idSet.has(e.source) && idSet.has(e.target));
    const cleanName = name.trim() || `Custom IC ${get().customICs.length + 1}`;
    const shortName = cleanName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'CIC';
    const def: CustomICDefinition = {
      id: `cic-${Date.now()}`,
      name: cleanName,
      shortName,
      nodeCount: selected.length,
      nodes: JSON.parse(JSON.stringify(selected)),
      edges: JSON.parse(JSON.stringify(internalEdges)),
      createdAt: Date.now(),
    };
    const nextICs = [...get().customICs, def];
    set({
      customICs: nextICs,
      statusMessage: `Packaged "${cleanName}" (${selected.length} parts) into Custom ICs`,
    });
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('logicdiff-custom-ics-v1', JSON.stringify(nextICs));
      } catch {
        // ignore quota
      }
    }
  },

  setSketchModalOpen: (sketchModalOpen) => set({ sketchModalOpen }),

  toggleWatchNode: (nodeId) =>
    set((s) => {
      const exists = s.watchedNodeIds.includes(nodeId);
      return {
        watchedNodeIds: exists
          ? s.watchedNodeIds.filter((id) => id !== nodeId)
          : [...s.watchedNodeIds, nodeId],
        bottomDrawerOpen: true,
        statusMessage: exists ? 'Removed node from Scope' : 'Added node to Signal Scope',
      };
    }),

  toggleWatchEdge: (edgeId) =>
    set((s) => {
      const exists = s.watchedEdgeIds.includes(edgeId);
      return {
        watchedEdgeIds: exists
          ? s.watchedEdgeIds.filter((id) => id !== edgeId)
          : [...s.watchedEdgeIds, edgeId],
        bottomDrawerOpen: true,
        statusMessage: exists ? 'Removed wire from Scope' : 'Probing wire in Signal Scope',
      };
    }),

  setLogicFamily: (logicFamily) => set({ logicFamily }),

  sweepInputs: () => {
    const { nodes, edges } = get();
    const switches = nodes.filter((n) => n.data.kind === 'switch').slice(0, 4);
    if (switches.length === 0) {
      set({
        bottomDrawerOpen: true,
        statusMessage: 'Add toggle switches to sweep combinational inputs (or Step Clock for CPU)',
      });
      return;
    }
    const steps = Math.min(16, 1 << switches.length);
    const sweptSnaps: ClockSnapshot[] = [];
    let lastSim = simulateCircuit(nodes, edges, {}, false);

    for (let mask = 0; mask < steps; mask++) {
      const nextNodes = nodes.map((n) => {
        const sIdx = switches.findIndex((s) => s.id === n.id);
        if (sIdx === -1) return n;
        const bit: LogicValue = (mask >> (switches.length - 1 - sIdx)) & 1 ? '1' : '0';
        return {
          ...n,
          data: { ...n.data, value: bit, pinValues: { ...n.data.pinValues, out: bit } },
        };
      });
      lastSim = simulateCircuit(nextNodes, edges, {}, false);
      sweptSnaps.push(captureSnapshot(mask, lastSim.nodes, lastSim.edges, lastSim.sequentialState));
    }

    set({
      snapshots: sweptSnaps,
      clockCycle: steps - 1,
      activeSnapshotCycle: null,
      bottomDrawerOpen: true,
      statusMessage: `Swept ${steps} input combinations (T0..T${steps - 1})`,
    });
  },

  askAgentWithPrompt: (prompt) =>
    set({
      pendingAgentPrompt: prompt,
      rightDockOpen: true,
      rightDockTab: 'agent',
      mobileSheet: typeof window !== 'undefined' && window.innerWidth < 768 ? 'agent' : 'none',
    }),

  clearPendingAgentPrompt: () => set({ pendingAgentPrompt: null }),

  rotateNode: (nodeId) => {
    set({
      nodes: get().nodes.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              data: {
                ...n.data,
                rotation: (((n.data.rotation ?? 0) + 90) % 360) as 0 | 90 | 180 | 270,
              },
            }
          : n
      ),
    });
  },

  duplicateNode: (nodeId) => {
    const target = get().nodes.find((n) => n.id === nodeId);
    if (!target) return;
    nodeCounter += 1;
    const copy: LogicNode = {
      ...target,
      id: `${target.data.kind}-${nodeCounter}`,
      selected: false,
      position: { x: target.position.x + 36, y: target.position.y + 36 },
      data: {
        ...target.data,
        label: `${target.data.label}_c`,
        pinValues: { ...target.data.pinValues },
      },
    };
    set({ nodes: [...get().nodes, copy], statusMessage: `Duplicated ${target.data.label}` });
  },

  deleteNode: (nodeId) => {
    get().pushHistory();
    const nextNodes = get().nodes.filter((n) => n.id !== nodeId);
    const nextEdges = get().edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
    const sim = simulateCircuit(nextNodes, nextEdges, get().sequentialState, false);
    set({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      simStatus: {
        hasContention: sim.hasContention,
        hasFloating: sim.hasFloating,
        hasCycle: sim.hasCycle,
      },
      explainNodeId: get().explainNodeId === nodeId ? null : get().explainNodeId,
    });
    saveToLocalStorage(get());
  },

  explainNodeId: null,
  setExplainNodeId: (explainNodeId) =>
    set({
      explainNodeId,
      rightDockOpen: true,
      rightDockTab: 'agent',
      mobileSheet: typeof window !== 'undefined' && window.innerWidth < 768 ? 'agent' : 'none',
    }),

  statusMessage: null,
  setStatusMessage: (statusMessage) => set({ statusMessage }),
}));
