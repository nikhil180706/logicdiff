import type { Node, Edge } from '@xyflow/react';

export type LogicValue = '0' | '1' | 'X' | 'E';

export type ComponentCategory =
  | 'power'
  | 'inputs'
  | 'outputs'
  | 'gates'
  | 'plexers'
  | 'arithmetic'
  | 'sequential'
  | 'custom';

export type ComponentKind =
  // Power & Wiring
  | 'vcc'
  | 'gnd'
  | 'clock'
  | 'probe'
  | 'tunnel'
  // Inputs
  | 'switch'
  | 'button'
  | 'dip4'
  | 'const_byte'
  // Outputs & Displays
  | 'led'
  | 'rgb_led'
  | 'hex7seg'
  | 'display8bit'
  | 'buzzer'
  // Logic Gates
  | 'buffer'
  | 'tristate'
  | 'not'
  | 'and'
  | 'or'
  | 'nand'
  | 'nor'
  | 'xor'
  | 'xnor'
  // Plexers & Routing
  | 'mux'
  | 'mux4'
  | 'demux2'
  | 'dec2to4'
  | 'shifter'
  // Arithmetic & CPU Core
  | 'half_adder'
  | 'full_adder'
  | 'alu4'
  | 'alu8'
  | 'comparator'
  // Sequential & Memory
  | 'sr_latch'
  | 'dff'
  | 'jkff'
  | 'tff'
  | 'reg4'
  | 'reg8'
  | 'counter'
  | 'ram'
  | 'rom'
  // Custom & Prebuilt CPU ICs
  | 'control_unit'
  | 'inst_decoder';

export interface PinDef {
  id: string;
  label: string;
  direction: 'input' | 'output';
  /** Normalized vertical ratio (0..1) along the component edge */
  offset: number;
}

export interface ComponentSpec {
  kind: ComponentKind;
  name: string;
  shortName: string;
  category: ComponentCategory;
  description: string;
  width: number;
  height: number;
  inputs: PinDef[];
  outputs: PinDef[];
  defaultState?: Record<string, LogicValue | number>;
}

export type DiffStatus = 'add' | 'remove' | 'unchanged';

export interface GateNodeData extends Record<string, unknown> {
  kind: ComponentKind;
  label: string;
  rotation: 0 | 90 | 180 | 270;
  /** Live computed pin values keyed by pin id */
  pinValues: Record<string, LogicValue>;
  /** For toggle switch / clock / button / interactive state */
  value?: LogicValue;
  /** Optional bus value for multi-bit displays / registers */
  busValue?: number;
  /** Phase 3 diff overlay marker */
  diffStatus?: DiffStatus;
  /** Phase 3 what-if blast radius highlight */
  blastRadius?: boolean;
  /** Phase 4 low-confidence vision import flag */
  lowConfidence?: boolean;
  /** Forced fault override for What-If analysis */
  forcedFault?: LogicValue | null;
}

export interface SignalEdgeData extends Record<string, unknown> {
  value: LogicValue;
  diffStatus?: DiffStatus;
  blastRadius?: boolean;
  lowConfidence?: boolean;
  forcedFault?: LogicValue | null;
  label?: string;
}

export type LogicNode = Node<GateNodeData, 'gate'>;
export type LogicEdge = Edge<SignalEdgeData, 'signal'>;

export type ThemePreference = 'system' | 'light' | 'dark';
export type AgentMode = 'co-engineer' | 'tutor';
export type PresetId = 'broken-adder' | 'live-cpu' | 'sample-sketch';
export type RightDockTab = 'agent' | 'inspect' | 'truth-table';

export interface ClockSnapshot {
  cycle: number;
  timestamp: number;
  nodeValues: Record<string, Record<string, LogicValue>>;
  nodeBusValues?: Record<string, number | undefined>;
  signals: Record<string, LogicValue>;
  busSignals?: Record<string, number>;
  edgeSignals?: Record<string, LogicValue>;
  sequentialState?: Record<string, unknown>;
}

export interface PendingWireSource {
  nodeId: string;
  handleId: string;
  direction: 'input' | 'output';
}

export interface CircuitDiffSummary {
  id: string;
  title: string;
  passedRows: number;
  totalRows: number;
  verified: boolean;
}

export interface CustomICDefinition {
  id: string;
  name: string;
  shortName: string;
  nodeCount: number;
  nodes: LogicNode[];
  edges: LogicEdge[];
  createdAt: number;
}
