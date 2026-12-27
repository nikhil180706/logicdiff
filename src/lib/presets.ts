import type { LogicEdge, LogicNode, PresetId } from '@/types/circuit';

export interface PresetDefinition {
  id: PresetId;
  title: string;
  subtitle: string;
  nodes: LogicNode[];
  edges: LogicEdge[];
  /** Optional description of the intentional bug (used in Phase 3 diffs) */
  knownBug?: string;
}

/**
 * Preset 1: Broken 4-Bit Ripple-Carry Adder
 * Built from modular Full Adder ICs (FA0 -> FA1 -> FA2 -> FA3).
 * Intentional bug: Carry-out of FA1 is wired to FA2's B pin or FA2's Cout is floating (X).
 * Specifically, `e-fa2-cout-fa3` is omitted so bit 3 misses carry-in from bit 2 — ready for 1-click Root-Cause Trace & Verified Visual Diff in Phase 3.
 */
const BROKEN_ADDER_NODES: LogicNode[] = [
  // Clean aligned left input column (paired A/B rows + CIN)
  {
    id: 'sw-a0',
    type: 'gate',
    position: { x: 40, y: 36 },
    data: { kind: 'switch', label: 'A0', rotation: 0, value: '1', pinValues: { out: '1' } },
  },
  {
    id: 'sw-b0',
    type: 'gate',
    position: { x: 40, y: 88 },
    data: { kind: 'switch', label: 'B0', rotation: 0, value: '1', pinValues: { out: '1' } },
  },
  {
    id: 'sw-cin',
    type: 'gate',
    position: { x: 40, y: 140 },
    data: { kind: 'switch', label: 'CIN', rotation: 0, value: '0', pinValues: { out: '0' } },
  },
  {
    id: 'sw-a1',
    type: 'gate',
    position: { x: 40, y: 212 },
    data: { kind: 'switch', label: 'A1', rotation: 0, value: '1', pinValues: { out: '1' } },
  },
  {
    id: 'sw-b1',
    type: 'gate',
    position: { x: 40, y: 264 },
    data: { kind: 'switch', label: 'B1', rotation: 0, value: '1', pinValues: { out: '1' } },
  },
  {
    id: 'sw-a2',
    type: 'gate',
    position: { x: 40, y: 344 },
    data: { kind: 'switch', label: 'A2', rotation: 0, value: '0', pinValues: { out: '0' } },
  },
  {
    id: 'sw-b2',
    type: 'gate',
    position: { x: 40, y: 396 },
    data: { kind: 'switch', label: 'B2', rotation: 0, value: '0', pinValues: { out: '0' } },
  },
  {
    id: 'sw-a3',
    type: 'gate',
    position: { x: 40, y: 476 },
    data: { kind: 'switch', label: 'A3', rotation: 0, value: '0', pinValues: { out: '0' } },
  },
  {
    id: 'sw-b3',
    type: 'gate',
    position: { x: 40, y: 528 },
    data: { kind: 'switch', label: 'B3', rotation: 0, value: '0', pinValues: { out: '0' } },
  },

  // Clean vertical column of Full Adder ICs (FA0 -> FA1 -> FA2 -> FA3)
  {
    id: 'fa0',
    type: 'gate',
    position: { x: 268, y: 60 },
    data: { kind: 'full_adder', label: 'FA0', rotation: 0, pinValues: {} },
  },
  {
    id: 'fa1',
    type: 'gate',
    position: { x: 268, y: 196 },
    data: { kind: 'full_adder', label: 'FA1', rotation: 0, pinValues: {} },
  },
  {
    id: 'fa2',
    type: 'gate',
    position: { x: 268, y: 336 },
    data: { kind: 'full_adder', label: 'FA2', rotation: 0, pinValues: {} },
  },
  {
    id: 'fa3',
    type: 'gate',
    position: { x: 268, y: 472 },
    data: { kind: 'full_adder', label: 'FA3', rotation: 0, pinValues: {} },
  },

  // Clean aligned right output column (S0–S3 + COUT)
  {
    id: 'led-s0',
    type: 'gate',
    position: { x: 520, y: 64 },
    data: { kind: 'led', label: 'S0', rotation: 0, pinValues: {} },
  },
  {
    id: 'led-s1',
    type: 'gate',
    position: { x: 520, y: 196 },
    data: { kind: 'led', label: 'S1', rotation: 0, pinValues: {} },
  },
  {
    id: 'led-s2',
    type: 'gate',
    position: { x: 520, y: 336 },
    data: { kind: 'led', label: 'S2', rotation: 0, pinValues: {} },
  },
  {
    id: 'led-s3',
    type: 'gate',
    position: { x: 520, y: 444 },
    data: { kind: 'led', label: 'S3', rotation: 0, pinValues: {} },
  },
  {
    id: 'led-cout',
    type: 'gate',
    position: { x: 520, y: 516 },
    data: { kind: 'led', label: 'COUT', rotation: 0, pinValues: {} },
  },
];

const BROKEN_ADDER_EDGES: LogicEdge[] = [
  // FA0
  { id: 'e-a0-fa0', source: 'sw-a0', sourceHandle: 'out', target: 'fa0', targetHandle: 'a', type: 'signal', data: { value: '1' } },
  { id: 'e-b0-fa0', source: 'sw-b0', sourceHandle: 'out', target: 'fa0', targetHandle: 'b', type: 'signal', data: { value: '1' } },
  { id: 'e-cin-fa0', source: 'sw-cin', sourceHandle: 'out', target: 'fa0', targetHandle: 'cin', type: 'signal', data: { value: '0' } },
  { id: 'e-fa0-s0', source: 'fa0', sourceHandle: 'sum', target: 'led-s0', targetHandle: 'in', type: 'signal', data: { value: 'X' } },
  // FA1
  { id: 'e-a1-fa1', source: 'sw-a1', sourceHandle: 'out', target: 'fa1', targetHandle: 'a', type: 'signal', data: { value: '1' } },
  { id: 'e-b1-fa1', source: 'sw-b1', sourceHandle: 'out', target: 'fa1', targetHandle: 'b', type: 'signal', data: { value: '1' } },
  { id: 'e-c0-fa1', source: 'fa0', sourceHandle: 'cout', target: 'fa1', targetHandle: 'cin', type: 'signal', data: { value: 'X' } },
  { id: 'e-fa1-s1', source: 'fa1', sourceHandle: 'sum', target: 'led-s1', targetHandle: 'in', type: 'signal', data: { value: 'X' } },
  // FA2 — Intentional Bug: carry-in from FA1 is NOT connected to FA2 (disconnected carry chain)
  { id: 'e-a2-fa2', source: 'sw-a2', sourceHandle: 'out', target: 'fa2', targetHandle: 'a', type: 'signal', data: { value: '0' } },
  { id: 'e-b2-fa2', source: 'sw-b2', sourceHandle: 'out', target: 'fa2', targetHandle: 'b', type: 'signal', data: { value: '0' } },
  // Missing: { id: 'e-c1-fa2', source: 'fa1', sourceHandle: 'cout', target: 'fa2', targetHandle: 'cin' }
  { id: 'e-fa2-s2', source: 'fa2', sourceHandle: 'sum', target: 'led-s2', targetHandle: 'in', type: 'signal', data: { value: 'X' } },
  // FA3
  { id: 'e-a3-fa3', source: 'sw-a3', sourceHandle: 'out', target: 'fa3', targetHandle: 'a', type: 'signal', data: { value: '0' } },
  { id: 'e-b3-fa3', source: 'sw-b3', sourceHandle: 'out', target: 'fa3', targetHandle: 'b', type: 'signal', data: { value: '0' } },
  { id: 'e-c2-fa3', source: 'fa2', sourceHandle: 'cout', target: 'fa3', targetHandle: 'cin', type: 'signal', data: { value: 'X' } },
  { id: 'e-fa3-s3', source: 'fa3', sourceHandle: 'sum', target: 'led-s3', targetHandle: 'in', type: 'signal', data: { value: 'X' } },
  { id: 'e-fa3-cout', source: 'fa3', sourceHandle: 'cout', target: 'led-cout', targetHandle: 'in', type: 'signal', data: { value: 'X' } },
];

/**
 * Preset 2: Live 8-Bit CPU Core Showcase
 * Clock -> 4-Bit PC Counter -> RAM 16x8 -> 4-Bit ALU -> 8-Bit Accumulator -> 8-Bit Display + Zero Flag
 */
const LIVE_CPU_NODES: LogicNode[] = [
  {
    id: 'cpu-clk',
    type: 'gate',
    position: { x: 24, y: 112 },
    data: { kind: 'clock', label: 'CLK', rotation: 0, value: '0', pinValues: { out: '0' } },
  },
  {
    id: 'cpu-rst',
    type: 'gate',
    position: { x: 24, y: 196 },
    data: { kind: 'switch', label: 'RST', rotation: 0, value: '0', pinValues: { out: '0' } },
  },
  {
    id: 'cpu-op',
    type: 'gate',
    position: { x: 24, y: 280 },
    data: { kind: 'switch', label: 'SUB', rotation: 0, value: '0', pinValues: { out: '0' } },
  },
  {
    id: 'cpu-ld',
    type: 'gate',
    position: { x: 24, y: 364 },
    data: { kind: 'switch', label: 'LD', rotation: 0, value: '1', pinValues: { out: '1' } },
  },
  {
    id: 'cpu-pc',
    type: 'gate',
    position: { x: 170, y: 118 },
    data: { kind: 'counter', label: 'PC', rotation: 0, busValue: 0, pinValues: {} },
  },
  {
    id: 'cpu-ram',
    type: 'gate',
    position: { x: 350, y: 108 },
    data: { kind: 'ram', label: 'PROG_RAM', rotation: 0, busValue: 0x12, pinValues: {} },
  },
  {
    id: 'cpu-alu',
    type: 'gate',
    position: { x: 545, y: 140 },
    data: { kind: 'alu8', label: 'ALU8', rotation: 0, busValue: 0x12, pinValues: {} },
  },
  {
    id: 'cpu-acc',
    type: 'gate',
    position: { x: 760, y: 152 },
    data: { kind: 'reg8', label: 'ACC', rotation: 0, busValue: 0x00, pinValues: {} },
  },
  {
    id: 'cpu-disp',
    type: 'gate',
    position: { x: 940, y: 162 },
    data: { kind: 'display8bit', label: 'OUT_BUS', rotation: 0, busValue: 0x00, pinValues: {} },
  },
  {
    id: 'cpu-zero',
    type: 'gate',
    position: { x: 770, y: 300 },
    data: { kind: 'led', label: 'ZERO', rotation: 0, pinValues: {} },
  },
];

const LIVE_CPU_EDGES: LogicEdge[] = [
  { id: 'ec-clk-pc', source: 'cpu-clk', sourceHandle: 'out', target: 'cpu-pc', targetHandle: 'clk', type: 'signal', data: { value: '0' } },
  { id: 'ec-rst-pc', source: 'cpu-rst', sourceHandle: 'out', target: 'cpu-pc', targetHandle: 'rst', type: 'signal', data: { value: '0' } },
  { id: 'ec-pc-ram', source: 'cpu-pc', sourceHandle: 'q', target: 'cpu-ram', targetHandle: 'addr', type: 'signal', data: { value: '0' } },
  { id: 'ec-rst-din', source: 'cpu-rst', sourceHandle: 'out', target: 'cpu-ram', targetHandle: 'din', type: 'signal', data: { value: '0' } },
  { id: 'ec-rst-we', source: 'cpu-rst', sourceHandle: 'out', target: 'cpu-ram', targetHandle: 'we', type: 'signal', data: { value: '0' } },
  { id: 'ec-clk-ram', source: 'cpu-clk', sourceHandle: 'out', target: 'cpu-ram', targetHandle: 'clk', type: 'signal', data: { value: '0' } },
  { id: 'ec-ram-alu', source: 'cpu-ram', sourceHandle: 'dout', target: 'cpu-alu', targetHandle: 'a', type: 'signal', data: { value: '1' } },
  { id: 'ec-acc-alu', source: 'cpu-acc', sourceHandle: 'q', target: 'cpu-alu', targetHandle: 'b', type: 'signal', data: { value: '0' } },
  { id: 'ec-op-alu', source: 'cpu-op', sourceHandle: 'out', target: 'cpu-alu', targetHandle: 'op', type: 'signal', data: { value: '0' } },
  { id: 'ec-alu-acc', source: 'cpu-alu', sourceHandle: 'res', target: 'cpu-acc', targetHandle: 'd', type: 'signal', data: { value: '1' } },
  { id: 'ec-ld-acc', source: 'cpu-ld', sourceHandle: 'out', target: 'cpu-acc', targetHandle: 'en', type: 'signal', data: { value: '1' } },
  { id: 'ec-clk-acc', source: 'cpu-clk', sourceHandle: 'out', target: 'cpu-acc', targetHandle: 'clk', type: 'signal', data: { value: '0' } },
  { id: 'ec-acc-disp', source: 'cpu-acc', sourceHandle: 'q', target: 'cpu-disp', targetHandle: 'bus', type: 'signal', data: { value: '0' } },
  { id: 'ec-alu-zero', source: 'cpu-alu', sourceHandle: 'zero', target: 'cpu-zero', targetHandle: 'in', type: 'signal', data: { value: '0' } },
];

/**
 * Preset 3: Sample Whiteboard Sketch (pre-parsed majority-vote circuit)
 * Shows amber low-confidence highlights ready for Phase 4 Vision confirmation UX.
 */
const SAMPLE_SKETCH_NODES: LogicNode[] = [
  {
    id: 'sk-a',
    type: 'gate',
    position: { x: 60, y: 80 },
    data: { kind: 'switch', label: 'A', rotation: 0, value: '1', pinValues: { out: '1' } },
  },
  {
    id: 'sk-b',
    type: 'gate',
    position: { x: 60, y: 190 },
    data: { kind: 'switch', label: 'B', rotation: 0, value: '1', pinValues: { out: '1' } },
  },
  {
    id: 'sk-c',
    type: 'gate',
    position: { x: 60, y: 300 },
    data: { kind: 'switch', label: 'C', rotation: 0, value: '0', pinValues: { out: '0' } },
  },
  {
    id: 'sk-and1',
    type: 'gate',
    position: { x: 250, y: 76 },
    data: { kind: 'and', label: 'AND1', rotation: 0, pinValues: {} },
  },
  {
    id: 'sk-and2',
    type: 'gate',
    position: { x: 250, y: 186 },
    data: { kind: 'and', label: 'AND2', rotation: 0, lowConfidence: true, pinValues: {} },
  },
  {
    id: 'sk-and3',
    type: 'gate',
    position: { x: 250, y: 296 },
    data: { kind: 'and', label: 'AND3', rotation: 0, pinValues: {} },
  },
  {
    id: 'sk-or1',
    type: 'gate',
    position: { x: 430, y: 130 },
    data: { kind: 'or', label: 'OR1', rotation: 0, pinValues: {} },
  },
  {
    id: 'sk-or2',
    type: 'gate',
    position: { x: 580, y: 210 },
    data: { kind: 'or', label: 'OR2', rotation: 0, pinValues: {} },
  },
  {
    id: 'sk-led',
    type: 'gate',
    position: { x: 740, y: 214 },
    data: { kind: 'led', label: 'MAJ', rotation: 0, pinValues: {} },
  },
];

const SAMPLE_SKETCH_EDGES: LogicEdge[] = [
  { id: 'es-a-1', source: 'sk-a', sourceHandle: 'out', target: 'sk-and1', targetHandle: 'a', type: 'signal', data: { value: '1' } },
  { id: 'es-b-1', source: 'sk-b', sourceHandle: 'out', target: 'sk-and1', targetHandle: 'b', type: 'signal', data: { value: '1' } },
  { id: 'es-b-2', source: 'sk-b', sourceHandle: 'out', target: 'sk-and2', targetHandle: 'a', type: 'signal', data: { value: '1', lowConfidence: true } },
  { id: 'es-c-2', source: 'sk-c', sourceHandle: 'out', target: 'sk-and2', targetHandle: 'b', type: 'signal', data: { value: '0' } },
  { id: 'es-a-3', source: 'sk-a', sourceHandle: 'out', target: 'sk-and3', targetHandle: 'a', type: 'signal', data: { value: '1' } },
  { id: 'es-c-3', source: 'sk-c', sourceHandle: 'out', target: 'sk-and3', targetHandle: 'b', type: 'signal', data: { value: '0' } },
  { id: 'es-1-o1', source: 'sk-and1', sourceHandle: 'out', target: 'sk-or1', targetHandle: 'a', type: 'signal', data: { value: 'X' } },
  { id: 'es-2-o1', source: 'sk-and2', sourceHandle: 'out', target: 'sk-or1', targetHandle: 'b', type: 'signal', data: { value: 'X' } },
  { id: 'es-o1-o2', source: 'sk-or1', sourceHandle: 'out', target: 'sk-or2', targetHandle: 'a', type: 'signal', data: { value: 'X' } },
  { id: 'es-3-o2', source: 'sk-and3', sourceHandle: 'out', target: 'sk-or2', targetHandle: 'b', type: 'signal', data: { value: 'X' } },
  { id: 'es-o2-led', source: 'sk-or2', sourceHandle: 'out', target: 'sk-led', targetHandle: 'in', type: 'signal', data: { value: 'X' } },
];

export const JUDGE_PRESETS: Record<PresetId, PresetDefinition> = {
  'broken-adder': {
    id: 'broken-adder',
    title: 'Broken 4-Bit Adder',
    subtitle: 'FA1 carry-out is disconnected from FA2 Cin — ready for Root-Cause Trace.',
    nodes: BROKEN_ADDER_NODES,
    edges: BROKEN_ADDER_EDGES,
    knownBug: 'Missing carry wire between FA1.cout and FA2.cin (leaving FA2.cin floating X).',
  },
  'live-cpu': {
    id: 'live-cpu',
    title: 'Live 8-Bit CPU',
    subtitle: 'Step Clock to execute PC → RAM → ALU → ACC and inspect Time-Travel waveforms.',
    nodes: LIVE_CPU_NODES,
    edges: LIVE_CPU_EDGES,
  },
  'sample-sketch': {
    id: 'sample-sketch',
    title: 'Sample Whiteboard Sketch',
    subtitle: '3-input majority voter parsed from sketch (amber items need confirmation).',
    nodes: SAMPLE_SKETCH_NODES,
    edges: SAMPLE_SKETCH_EDGES,
  },
};
