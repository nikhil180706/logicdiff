import type {
  ClockSnapshot,
  LogicEdge,
  LogicNode,
  LogicValue,
} from '@/types/circuit';

export const DEFAULT_RAM_TABLE = [
  0x12, 0x24, 0x0f, 0x33, 0x07, 0x55, 0xaa, 0x01,
  0x08, 0x10, 0x20, 0x04, 0x19, 0x02, 0x0c, 0x00,
];

export const DEFAULT_ROM_TABLE = [
  0x10, 0x22, 0x0f, 0x3a, 0x01, 0x44, 0x80, 0x55,
  0x12, 0x06, 0x28, 0x03, 0x1f, 0x40, 0x09, 0xff,
];

export interface SequentialState {
  q?: LogicValue;
  lastClk?: LogicValue;
  reg?: number;
  ram?: number[];
}

export interface SimulationResult {
  nodes: LogicNode[];
  edges: LogicEdge[];
  sequentialState: Record<string, SequentialState>;
  edgeSignals: Record<string, LogicValue>;
  hasContention: boolean;
  hasFloating: boolean;
  hasCycle: boolean;
}

/** 4-state Boolean helpers (IEEE-style conservative propagation) */
function evalNot(a: LogicValue): LogicValue {
  if (a === 'E') return 'E';
  if (a === 'X') return 'X';
  return a === '1' ? '0' : '1';
}

function evalAnd(a: LogicValue, b: LogicValue): LogicValue {
  if (a === 'E' || b === 'E') return 'E';
  if (a === '0' || b === '0') return '0';
  if (a === '1' && b === '1') return '1';
  return 'X';
}

function evalOr(a: LogicValue, b: LogicValue): LogicValue {
  if (a === 'E' || b === 'E') return 'E';
  if (a === '1' || b === '1') return '1';
  if (a === '0' && b === '0') return '0';
  return 'X';
}

function evalXor(a: LogicValue, b: LogicValue): LogicValue {
  if (a === 'E' || b === 'E') return 'E';
  if (a === 'X' || b === 'X') return 'X';
  return a !== b ? '1' : '0';
}

/** Sub-circuit IC expansions built strictly from primitive 4-state gates */
function evalHalfAdder(a: LogicValue, b: LogicValue): { sum: LogicValue; cout: LogicValue } {
  return {
    sum: evalXor(a, b),
    cout: evalAnd(a, b),
  };
}

function evalFullAdder(
  a: LogicValue,
  b: LogicValue,
  cin: LogicValue
): { sum: LogicValue; cout: LogicValue } {
  const ha1 = evalHalfAdder(a, b);
  const ha2 = evalHalfAdder(ha1.sum, cin);
  return {
    sum: ha2.sum,
    cout: evalOr(ha1.cout, ha2.cout),
  };
}

/** Resolve multiple wires connected to the same input pin (bus contention check) */
function resolveDrivers(values: LogicValue[]): { value: LogicValue; contention: boolean } {
  if (values.length === 0) return { value: 'X', contention: false };
  if (values.includes('E')) return { value: 'E', contention: true };
  const definite = values.filter((v) => v === '0' || v === '1');
  if (definite.length === 0) return { value: 'X', contention: false };
  const first = definite[0];
  if (definite.some((v) => v !== first)) {
    return { value: 'E', contention: true };
  }
  return { value: first, contention: false };
}

function toBit(v: LogicValue): number {
  return v === '1' ? 1 : 0;
}

function bitsToNibble(d3: LogicValue, d2: LogicValue, d1: LogicValue, d0: LogicValue): number {
  return (toBit(d3) << 3) | (toBit(d2) << 2) | (toBit(d1) << 1) | toBit(d0);
}

/**
 * Deterministic 4-state simulation engine.
 * - Evaluates combinational gates & custom sub-circuit ICs with cycle detection.
 * - Applies rising-edge updates for sequential elements when `tickEdge` is true.
 * - Respects `forcedFault` overrides on nodes/edges for What-If analysis (Phase 3 ready).
 */
export function simulateCircuit(
  inputNodes: LogicNode[],
  inputEdges: LogicEdge[],
  prevSeq: Record<string, SequentialState> = {},
  tickEdge = false
): SimulationResult {
  const seq: Record<string, SequentialState> = {};
  for (const [k, v] of Object.entries(prevSeq)) {
    seq[k] = {
      ...v,
      ram: v.ram ? [...v.ram] : undefined,
    };
  }

  // Group incoming edges by target nodeId -> targetHandle
  const incoming = new Map<string, Map<string, LogicEdge[]>>();
  for (const edge of inputEdges) {
    if (edge.data?.diffStatus === 'remove') continue;
    const handle = edge.targetHandle ?? 'in';
    let byHandle = incoming.get(edge.target);
    if (!byHandle) {
      byHandle = new Map();
      incoming.set(edge.target, byHandle);
    }
    const list = byHandle.get(handle) ?? [];
    list.push(edge);
    byHandle.set(handle, list);
  }

  // Working node pin maps and bus values
  const pinMap = new Map<string, Record<string, LogicValue>>();
  const busMap = new Map<string, number | undefined>();

  for (const n of inputNodes) {
    if (n.data.diffStatus === 'remove') {
      pinMap.set(n.id, { ...n.data.pinValues });
      continue;
    }
    const basePins: Record<string, LogicValue> = { ...(n.data.pinValues ?? {}) };
    if (n.data.kind === 'switch' || n.data.kind === 'clock') {
      const val = n.data.forcedFault ?? n.data.value ?? '0';
      basePins.out = val;
    }
    pinMap.set(n.id, basePins);
    busMap.set(n.id, n.data.busValue);
  }

  let hasContention = false;
  let hasCycle = false;

  const getDrivenPin = (
    nodeId: string,
    handleId: string
  ): { value: LogicValue; sourceBus?: number } => {
    const byHandle = incoming.get(nodeId);
    const edgeList = byHandle?.get(handleId) ?? [];
    const vals: LogicValue[] = [];
    let sourceBus: number | undefined;

    for (const e of edgeList) {
      if (e.data?.forcedFault) {
        vals.push(e.data.forcedFault);
        continue;
      }
      const srcPins = pinMap.get(e.source);
      const srcHandle = e.sourceHandle ?? 'out';
      vals.push(srcPins?.[srcHandle] ?? 'X');
      const b = busMap.get(e.source);
      if (b !== undefined) sourceBus = b;
    }

    const resolved = resolveDrivers(vals);
    if (resolved.contention) hasContention = true;
    return { value: resolved.value, sourceBus };
  };

  // Iterative fixed-point propagation (max 24 passes handles feedback safely)
  const MAX_ITERS = 24;
  let changed = true;
  let iter = 0;

  while (changed && iter < MAX_ITERS) {
    changed = false;
    iter += 1;

    for (const node of inputNodes) {
      if (node.data.diffStatus === 'remove') continue;
      const pins = pinMap.get(node.id)!;
      const next: Record<string, LogicValue> = { ...pins };
      let nextBus = busMap.get(node.id);
      const kind = node.data.kind;

      switch (kind) {
        case 'vcc': {
          next.out = node.data.forcedFault ?? '1';
          break;
        }
        case 'gnd': {
          next.out = node.data.forcedFault ?? '0';
          break;
        }
        case 'switch':
        case 'clock':
        case 'button': {
          next.out = node.data.forcedFault ?? node.data.value ?? '0';
          break;
        }
        case 'dip4': {
          const val = node.data.value === '1' ? 0x0f : (node.data.busValue ?? 0x05);
          next.out = val > 0 ? '1' : '0';
          nextBus = val & 0x0f;
          break;
        }
        case 'const_byte': {
          const val = node.data.busValue ?? 0x05;
          next.out = val > 0 ? '1' : '0';
          nextBus = val & 0xff;
          break;
        }
        case 'probe': {
          const inp = getDrivenPin(node.id, 'in');
          next.in = inp.value;
          next.out = node.data.forcedFault ?? inp.value;
          nextBus = inp.sourceBus;
          break;
        }
        case 'tunnel': {
          const inp = getDrivenPin(node.id, 'in');
          let val: LogicValue = inp.value;
          let bus = inp.sourceBus;
          // Wireless propagation: match any driven tunnel sharing the same label
          if (val === 'X') {
            const label = node.data.label.trim().toUpperCase();
            for (const peer of inputNodes) {
              if (
                peer.id !== node.id &&
                peer.data.kind === 'tunnel' &&
                peer.data.label.trim().toUpperCase() === label
              ) {
                const pDrv = getDrivenPin(peer.id, 'in');
                if (pDrv.value !== 'X') {
                  val = pDrv.value;
                  bus = pDrv.sourceBus;
                  break;
                }
              }
            }
          }
          next.in = inp.value;
          next.out = node.data.forcedFault ?? val;
          nextBus = bus;
          break;
        }
        case 'led':
        case 'buzzer': {
          next.in = getDrivenPin(node.id, 'in').value;
          break;
        }
        case 'rgb_led': {
          next.r = getDrivenPin(node.id, 'r').value;
          next.g = getDrivenPin(node.id, 'g').value;
          next.b = getDrivenPin(node.id, 'b').value;
          break;
        }
        case 'buffer': {
          const a = getDrivenPin(node.id, 'a').value;
          next.a = a;
          next.out = node.data.forcedFault ?? a;
          break;
        }
        case 'tristate': {
          const a = getDrivenPin(node.id, 'a').value;
          const en = getDrivenPin(node.id, 'en').value;
          next.a = a;
          next.en = en;
          next.out = node.data.forcedFault ?? (en === '1' ? a : en === 'E' ? 'E' : 'X');
          break;
        }
        case 'mux4': {
          const d0 = getDrivenPin(node.id, 'd0').value;
          const d1 = getDrivenPin(node.id, 'd1').value;
          const d2 = getDrivenPin(node.id, 'd2').value;
          const d3 = getDrivenPin(node.id, 'd3').value;
          const s0 = getDrivenPin(node.id, 's0').value;
          next.d0 = d0;
          next.d1 = d1;
          next.d2 = d2;
          next.d3 = d3;
          next.s0 = s0;
          next.out = node.data.forcedFault ?? (s0 === '1' ? d1 : d0);
          break;
        }
        case 'demux2': {
          const d = getDrivenPin(node.id, 'd').value;
          const sel = getDrivenPin(node.id, 'sel').value;
          next.d = d;
          next.sel = sel;
          next.y0 = sel === '0' ? d : '0';
          next.y1 = sel === '1' ? d : '0';
          break;
        }
        case 'dec2to4': {
          const a1 = getDrivenPin(node.id, 'a1').value;
          const a0 = getDrivenPin(node.id, 'a0').value;
          next.a1 = a1;
          next.a0 = a0;
          const idx = (toBit(a1) << 1) | toBit(a0);
          next.y0 = idx === 0 ? '1' : '0';
          next.y1 = idx === 1 ? '1' : '0';
          next.y2 = idx === 2 ? '1' : '0';
          next.y3 = idx === 3 ? '1' : '0';
          break;
        }
        case 'shifter': {
          const d = getDrivenPin(node.id, 'd');
          const dir = getDrivenPin(node.id, 'dir').value;
          next.d = d.value;
          next.dir = dir;
          const raw = d.sourceBus ?? toBit(d.value);
          const shifted = dir === '1' ? raw >> 1 : (raw << 1) & 0xff;
          next.out = shifted > 0 ? '1' : '0';
          nextBus = shifted;
          break;
        }
        case 'comparator': {
          const a = getDrivenPin(node.id, 'a');
          const b = getDrivenPin(node.id, 'b');
          next.a = a.value;
          next.b = b.value;
          const av = a.sourceBus ?? toBit(a.value);
          const bv = b.sourceBus ?? toBit(b.value);
          next.gt = av > bv ? '1' : '0';
          next.eq = av === bv ? '1' : '0';
          next.lt = av < bv ? '1' : '0';
          break;
        }
        case 'sr_latch': {
          const s = getDrivenPin(node.id, 's').value;
          const r = getDrivenPin(node.id, 'r').value;
          next.s = s;
          next.r = r;
          const st = seq[node.id] ?? { q: '0' };
          let qVal = st.q ?? '0';
          if (s === '1' && r === '1') qVal = 'E';
          else if (s === '1') qVal = '1';
          else if (r === '1') qVal = '0';
          seq[node.id] = { ...st, q: qVal };
          next.q = qVal;
          next.qn = evalNot(qVal);
          break;
        }
        case 'tff': {
          const tPin = getDrivenPin(node.id, 't').value;
          const clk = getDrivenPin(node.id, 'clk').value;
          next.t = tPin;
          next.clk = clk;
          const st = seq[node.id] ?? { q: '0', lastClk: '0' };
          const qVal = node.data.forcedFault ?? st.q ?? '0';
          next.q = qVal;
          next.qn = evalNot(qVal);
          break;
        }
        case 'rom': {
          const addr = getDrivenPin(node.id, 'addr');
          next.addr = addr.value;
          const st = seq[node.id];
          const table = st?.ram ?? DEFAULT_ROM_TABLE;
          const byte = table[(addr.sourceBus ?? toBit(addr.value)) % table.length] ?? 0;
          next.dout = byte > 0 ? '1' : '0';
          nextBus = byte;
          break;
        }
        case 'control_unit': {
          const op = getDrivenPin(node.id, 'op').value;
          const clk = getDrivenPin(node.id, 'clk').value;
          next.op = op;
          next.clk = clk;
          next.ld = op === '1' ? '0' : '1';
          next.we = op === '1' ? '1' : '0';
          break;
        }
        case 'inst_decoder': {
          const inst = getDrivenPin(node.id, 'inst');
          next.inst = inst.value;
          const bVal = inst.sourceBus ?? toBit(inst.value);
          next.alu = bVal % 2 === 1 ? '1' : '0';
          next.jmp = bVal > 3 ? '1' : '0';
          break;
        }
        case 'hex7seg': {
          const d3 = getDrivenPin(node.id, 'd3').value;
          const d2 = getDrivenPin(node.id, 'd2').value;
          const d1 = getDrivenPin(node.id, 'd1').value;
          const d0 = getDrivenPin(node.id, 'd0').value;
          next.d3 = d3;
          next.d2 = d2;
          next.d1 = d1;
          next.d0 = d0;
          nextBus = bitsToNibble(d3, d2, d1, d0);
          break;
        }
        case 'display8bit': {
          const drv = getDrivenPin(node.id, 'bus');
          next.bus = drv.value;
          nextBus = drv.sourceBus !== undefined ? drv.sourceBus & 0xff : toBit(drv.value);
          break;
        }
        case 'not': {
          const a = getDrivenPin(node.id, 'a').value;
          next.a = a;
          next.out = node.data.forcedFault ?? evalNot(a);
          break;
        }
        case 'and': {
          const a = getDrivenPin(node.id, 'a').value;
          const b = getDrivenPin(node.id, 'b').value;
          next.a = a;
          next.b = b;
          next.out = node.data.forcedFault ?? evalAnd(a, b);
          break;
        }
        case 'nand': {
          const a = getDrivenPin(node.id, 'a').value;
          const b = getDrivenPin(node.id, 'b').value;
          next.a = a;
          next.b = b;
          next.out = node.data.forcedFault ?? evalNot(evalAnd(a, b));
          break;
        }
        case 'or': {
          const a = getDrivenPin(node.id, 'a').value;
          const b = getDrivenPin(node.id, 'b').value;
          next.a = a;
          next.b = b;
          next.out = node.data.forcedFault ?? evalOr(a, b);
          break;
        }
        case 'nor': {
          const a = getDrivenPin(node.id, 'a').value;
          const b = getDrivenPin(node.id, 'b').value;
          next.a = a;
          next.b = b;
          next.out = node.data.forcedFault ?? evalNot(evalOr(a, b));
          break;
        }
        case 'xor': {
          const a = getDrivenPin(node.id, 'a').value;
          const b = getDrivenPin(node.id, 'b').value;
          next.a = a;
          next.b = b;
          next.out = node.data.forcedFault ?? evalXor(a, b);
          break;
        }
        case 'xnor': {
          const a = getDrivenPin(node.id, 'a').value;
          const b = getDrivenPin(node.id, 'b').value;
          next.a = a;
          next.b = b;
          next.out = node.data.forcedFault ?? evalNot(evalXor(a, b));
          break;
        }
        case 'mux': {
          const a = getDrivenPin(node.id, 'a').value;
          const b = getDrivenPin(node.id, 'b').value;
          const sel = getDrivenPin(node.id, 'sel').value;
          next.a = a;
          next.b = b;
          next.sel = sel;
          next.out =
            node.data.forcedFault ??
            (sel === 'E' ? 'E' : sel === 'X' ? 'X' : sel === '1' ? b : a);
          break;
        }
        case 'half_adder': {
          const a = getDrivenPin(node.id, 'a').value;
          const b = getDrivenPin(node.id, 'b').value;
          const res = evalHalfAdder(a, b);
          next.a = a;
          next.b = b;
          next.sum = node.data.forcedFault ?? res.sum;
          next.cout = res.cout;
          break;
        }
        case 'full_adder': {
          const a = getDrivenPin(node.id, 'a').value;
          const b = getDrivenPin(node.id, 'b').value;
          const cin = getDrivenPin(node.id, 'cin').value;
          const res = evalFullAdder(a, b, cin);
          next.a = a;
          next.b = b;
          next.cin = cin;
          next.sum = node.data.forcedFault ?? res.sum;
          next.cout = res.cout;
          break;
        }
        case 'dff': {
          const d = getDrivenPin(node.id, 'd').value;
          const clk = getDrivenPin(node.id, 'clk').value;
          next.d = d;
          next.clk = clk;
          const st = seq[node.id] ?? { q: '0', lastClk: '0' };
          const qVal = node.data.forcedFault ?? st.q ?? '0';
          next.q = qVal;
          next.qn = evalNot(qVal);
          break;
        }
        case 'jkff': {
          const j = getDrivenPin(node.id, 'j').value;
          const k = getDrivenPin(node.id, 'k').value;
          const clk = getDrivenPin(node.id, 'clk').value;
          next.j = j;
          next.k = k;
          next.clk = clk;
          const st = seq[node.id] ?? { q: '0', lastClk: '0' };
          const qVal = node.data.forcedFault ?? st.q ?? '0';
          next.q = qVal;
          next.qn = evalNot(qVal);
          break;
        }
        case 'counter': {
          const clk = getDrivenPin(node.id, 'clk').value;
          const rst = getDrivenPin(node.id, 'rst').value;
          next.clk = clk;
          next.rst = rst;
          const st = seq[node.id] ?? { reg: node.data.busValue ?? 0, lastClk: '0' };
          const val = (st.reg ?? 0) & 0xf;
          next.q = val > 0 ? '1' : '0';
          nextBus = val;
          break;
        }
        case 'reg4': {
          const d = getDrivenPin(node.id, 'd');
          const en = getDrivenPin(node.id, 'en').value;
          const clk = getDrivenPin(node.id, 'clk').value;
          next.d = d.value;
          next.en = en;
          next.clk = clk;
          const st = seq[node.id] ?? { reg: node.data.busValue ?? 0, lastClk: '0' };
          const val = (st.reg ?? 0) & 0xf;
          next.q = val > 0 ? '1' : '0';
          nextBus = val;
          break;
        }
        case 'reg8': {
          const d = getDrivenPin(node.id, 'd');
          const en = getDrivenPin(node.id, 'en').value;
          const clk = getDrivenPin(node.id, 'clk').value;
          next.d = d.value;
          next.en = en;
          next.clk = clk;
          const st = seq[node.id] ?? { reg: node.data.busValue ?? 0, lastClk: '0' };
          const val = (st.reg ?? 0) & 0xff;
          next.q = val > 0 ? '1' : '0';
          nextBus = val;
          break;
        }
        case 'ram': {
          const addr = getDrivenPin(node.id, 'addr');
          const din = getDrivenPin(node.id, 'din');
          const we = getDrivenPin(node.id, 'we').value;
          const clk = getDrivenPin(node.id, 'clk').value;
          next.addr = addr.value;
          next.din = din.value;
          next.we = we;
          next.clk = clk;
          const st = seq[node.id] ?? {
            ram: [...DEFAULT_RAM_TABLE],
            lastClk: '0',
          };
          const aIdx = (addr.sourceBus ?? toBit(addr.value)) & 0xf;
          const outByte = st.ram?.[aIdx] ?? 0;
          next.dout = outByte > 0 ? '1' : '0';
          nextBus = outByte;
          break;
        }
        case 'alu4':
        case 'alu8': {
          const mask = node.data.kind === 'alu8' ? 0xff : 0x0f;
          const a = getDrivenPin(node.id, 'a');
          const b = getDrivenPin(node.id, 'b');
          const op = getDrivenPin(node.id, 'op').value;
          next.a = a.value;
          next.b = b.value;
          next.op = op;
          const aVal = (a.sourceBus ?? toBit(a.value)) & mask;
          const bVal = (b.sourceBus ?? toBit(b.value)) & mask;
          const res = (op === '1' ? aVal - bVal : aVal + bVal) & mask;
          next.res = res > 0 ? '1' : '0';
          next.zero = res === 0 ? '1' : '0';
          nextBus = res;
          break;
        }
      }

      // Check change
      const prevKeys = Object.keys(pins);
      const nextKeys = Object.keys(next);
      if (
        prevKeys.length !== nextKeys.length ||
        nextKeys.some((k) => pins[k] !== next[k]) ||
        busMap.get(node.id) !== nextBus
      ) {
        pinMap.set(node.id, next);
        busMap.set(node.id, nextBus);
        changed = true;
      }
    }
  }

  if (iter >= MAX_ITERS && changed) {
    hasCycle = true;
  }

  // Rising-edge sequential state transitions (runs once per explicit clock tick)
  if (tickEdge) {
    for (const node of inputNodes) {
      if (node.data.diffStatus === 'remove') continue;
      const pins = pinMap.get(node.id)!;
      const clk = pins.clk ?? '0';
      const prev = seq[node.id] ?? {};
      const rising = clk === '1' && prev.lastClk !== '1';

      if (node.data.kind === 'dff') {
        const nextQ = rising ? (pins.d === '1' || pins.d === '0' ? pins.d : prev.q ?? '0') : prev.q ?? '0';
        seq[node.id] = { q: nextQ, lastClk: clk };
        pins.q = nextQ;
        pins.qn = evalNot(nextQ);
      } else if (node.data.kind === 'jkff') {
        let nextQ = prev.q ?? '0';
        if (rising) {
          const j = pins.j;
          const k = pins.k;
          if (j === '1' && k === '0') nextQ = '1';
          else if (j === '0' && k === '1') nextQ = '0';
          else if (j === '1' && k === '1') nextQ = evalNot(nextQ);
        }
        seq[node.id] = { q: nextQ, lastClk: clk };
        pins.q = nextQ;
        pins.qn = evalNot(nextQ);
      } else if (node.data.kind === 'tff') {
        let nextQ = prev.q ?? '0';
        if (rising && pins.t === '1') {
          nextQ = evalNot(nextQ);
        }
        seq[node.id] = { q: nextQ, lastClk: clk };
        pins.q = nextQ;
        pins.qn = evalNot(nextQ);
      } else if (node.data.kind === 'counter') {
        let nextVal = prev.reg ?? node.data.busValue ?? 0;
        if (rising) {
          nextVal = pins.rst === '1' ? 0 : (nextVal + 1) & 0xf;
        }
        seq[node.id] = { reg: nextVal, lastClk: clk };
        pins.q = nextVal > 0 ? '1' : '0';
        busMap.set(node.id, nextVal);
      } else if (node.data.kind === 'reg4' || node.data.kind === 'reg8') {
        const mask = node.data.kind === 'reg4' ? 0xf : 0xff;
        let nextVal = prev.reg ?? node.data.busValue ?? 0;
        if (rising && (pins.en === '1' || pins.en === 'X')) {
          const dDrv = getDrivenPin(node.id, 'd');
          nextVal = (dDrv.sourceBus ?? toBit(dDrv.value)) & mask;
        }
        seq[node.id] = { reg: nextVal, lastClk: clk };
        pins.q = nextVal > 0 ? '1' : '0';
        busMap.set(node.id, nextVal);
      } else if (node.data.kind === 'ram') {
        const mem = prev.ram ? [...prev.ram] : [...DEFAULT_RAM_TABLE];
        const addrDrv = getDrivenPin(node.id, 'addr');
        const dinDrv = getDrivenPin(node.id, 'din');
        const aIdx = (addrDrv.sourceBus ?? toBit(addrDrv.value)) & 0xf;
        if (rising && pins.we === '1') {
          mem[aIdx] = (dinDrv.sourceBus ?? toBit(dinDrv.value)) & 0xff;
        }
        seq[node.id] = { ram: mem, lastClk: clk };
        busMap.set(node.id, mem[aIdx]);
        pins.dout = mem[aIdx] > 0 ? '1' : '0';
      }
    }

    // One more quick combinational pass so downstream displays reflect updated sequential outputs
    const afterTick = simulateCircuit(
      inputNodes.map((n) => ({
        ...n,
        data: {
          ...n.data,
          pinValues: pinMap.get(n.id) ?? n.data.pinValues,
          busValue: busMap.get(n.id),
        },
      })),
      inputEdges,
      seq,
      false
    );
    return {
      ...afterTick,
      sequentialState: seq,
      hasContention: hasContention || afterTick.hasContention,
      hasCycle: hasCycle || afterTick.hasCycle,
    };
  }

  let hasFloating = false;
  const edgeSignals: Record<string, LogicValue> = {};

  const outEdges: LogicEdge[] = inputEdges.map((e) => {
    const srcPins = pinMap.get(e.source);
    const val = e.data?.forcedFault ?? srcPins?.[e.sourceHandle ?? 'out'] ?? 'X';
    if (val === 'X') hasFloating = true;
    edgeSignals[e.id] = val;
    return {
      ...e,
      data: {
        ...e.data,
        value: val,
      },
    };
  });

  const outNodes: LogicNode[] = inputNodes.map((n) => {
    const pins = pinMap.get(n.id) ?? {};
    if (Object.values(pins).some((v) => v === 'X')) hasFloating = true;
    return {
      ...n,
      data: {
        ...n.data,
        pinValues: pins,
        busValue: busMap.get(n.id),
      },
    };
  });

  return {
    nodes: outNodes,
    edges: outEdges,
    sequentialState: seq,
    edgeSignals,
    hasContention,
    hasFloating,
    hasCycle,
  };
}

/** Capture an immutable snapshot for Clock Time-Travel waveform rewinding */
export function captureSnapshot(
  cycle: number,
  nodes: LogicNode[],
  edges: LogicEdge[],
  sequentialState: Record<string, SequentialState>
): ClockSnapshot {
  const nodeValues: Record<string, Record<string, LogicValue>> = {};
  const nodeBusValues: Record<string, number | undefined> = {};
  const signals: Record<string, LogicValue> = {};
  const busSignals: Record<string, number> = {};
  const edgeSignals: Record<string, LogicValue> = {};

  for (const e of edges) {
    edgeSignals[e.id] = e.data?.value ?? 'X';
  }

  for (const n of nodes) {
    nodeValues[n.id] = { ...(n.data.pinValues ?? {}) };
    if (n.data.busValue !== undefined) {
      nodeBusValues[n.id] = n.data.busValue;
    }
    if (
      n.data.kind === 'display8bit' ||
      n.data.kind === 'hex7seg' ||
      n.data.kind === 'reg8' ||
      n.data.kind === 'reg4' ||
      n.data.kind === 'counter' ||
      n.data.kind === 'alu8' ||
      n.data.kind === 'alu4'
    ) {
      if (n.data.busValue !== undefined) {
        busSignals[n.data.label] = n.data.busValue;
      }
    }
    if (n.data.kind === 'clock') {
      signals[n.data.label] = n.data.value ?? n.data.pinValues?.out ?? '0';
    } else if (n.data.kind === 'led' || n.data.kind === 'buzzer') {
      signals[n.data.label] = n.data.pinValues?.in ?? 'X';
    }
  }

  // Fallback: if no LEDs/clock, include switches
  if (Object.keys(signals).length === 0) {
    for (const n of nodes) {
      if (n.data.kind === 'switch') {
        signals[n.data.label] = n.data.value ?? n.data.pinValues?.out ?? '0';
      }
    }
  }

  return {
    cycle,
    timestamp: Date.now(),
    nodeValues,
    nodeBusValues,
    signals,
    busSignals,
    edgeSignals,
    sequentialState: JSON.parse(JSON.stringify(sequentialState)),
  };
}

export interface TruthTableRow {
  inputs: Record<string, LogicValue>;
  outputs: Record<string, LogicValue>;
  expected?: Record<string, LogicValue>;
  mismatch?: boolean;
}

/** Exhaustive combinational truth-table generator (capped at 5 inputs = 32 rows) */
export function computeTruthTable(
  nodes: LogicNode[],
  edges: LogicEdge[]
): { inputLabels: string[]; outputLabels: string[]; rows: TruthTableRow[] } {
  const switches = nodes.filter((n) => n.data.kind === 'switch').slice(0, 5);
  const leds = nodes.filter((n) => n.data.kind === 'led');
  const inputLabels = switches.map((n) => n.data.label);
  const outputLabels = leds.map((n) => n.data.label);

  if (switches.length === 0 || leds.length === 0) {
    return { inputLabels, outputLabels, rows: [] };
  }

  const total = 1 << switches.length;
  const rows: TruthTableRow[] = [];

  for (let mask = 0; mask < total; mask++) {
    const testNodes = nodes.map((n) => {
      const idx = switches.findIndex((s) => s.id === n.id);
      if (idx === -1) return n;
      const bit: LogicValue = (mask >> (switches.length - 1 - idx)) & 1 ? '1' : '0';
      return {
        ...n,
        data: {
          ...n.data,
          value: bit,
          pinValues: { ...n.data.pinValues, out: bit },
        },
      };
    });

    const sim = simulateCircuit(testNodes, edges);
    const inputs: Record<string, LogicValue> = {};
    const outputs: Record<string, LogicValue> = {};

    for (const s of switches) {
      const found = sim.nodes.find((n) => n.id === s.id);
      inputs[s.data.label] = found?.data.pinValues?.out ?? '0';
    }
    for (const l of leds) {
      const found = sim.nodes.find((n) => n.id === l.id);
      outputs[l.data.label] = found?.data.pinValues?.in ?? 'X';
    }

    rows.push({ inputs, outputs });
  }

  return { inputLabels, outputLabels, rows };
}
