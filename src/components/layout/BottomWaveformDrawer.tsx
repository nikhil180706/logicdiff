'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Sparkles,
  Waves,
  Zap,
} from 'lucide-react';
import { computeSignalTelemetry } from '@/lib/scope-telemetry';
import { useLogicStore } from '@/store/useLogicStore';
import type { LogicValue } from '@/types/circuit';

const COL_W = 50;
const ROW_H = 26;
const Y_HIGH = 5;
const Y_LOW = 21;
const Y_MID = 13;

interface ScopeRow {
  key: string;
  label: string;
  kind: 'bit' | 'bus';
  nodeId?: string;
  values: LogicValue[];
  busValues?: number[];
}

function buildBitSegments(values: LogicValue[]) {
  const segs: Array<{ d: string; stroke: string; dashed?: boolean; width: number }> = [];
  let prevY: number | null = null;

  values.forEach((v, idx) => {
    const x0 = idx * COL_W;
    const x1 = x0 + COL_W;
    const y = v === '1' ? Y_HIGH : v === '0' ? Y_LOW : Y_MID;
    const stroke =
      v === '1'
        ? 'var(--signal-high)'
        : v === '0'
          ? 'var(--signal-low)'
          : 'var(--signal-error)';
    const dashed = v === 'X';
    const width = v === 'E' ? 2.6 : 1.9;

    if (prevY !== null && prevY !== y) {
      segs.push({ d: `M ${x0} ${prevY} L ${x0} ${y}`, stroke: 'var(--border-strong)', width: 1.4 });
    }
    segs.push({ d: `M ${x0} ${y} L ${x1} ${y}`, stroke, dashed, width });
    prevY = y;
  });

  return segs;
}

export function BottomWaveformDrawer() {
  const open = useLogicStore((s) => s.bottomDrawerOpen);
  const setOpen = useLogicStore((s) => s.setBottomDrawerOpen);
  const clockCycle = useLogicStore((s) => s.clockCycle);
  const snapshots = useLogicStore((s) => s.snapshots);
  const activeSnapshotCycle = useLogicStore((s) => s.activeSnapshotCycle);
  const rewindToCycle = useLogicStore((s) => s.rewindToCycle);
  const nodes = useLogicStore((s) => s.nodes);
  const edges = useLogicStore((s) => s.edges);
  const watchedNodeIds = useLogicStore((s) => s.watchedNodeIds);
  const watchedEdgeIds = useLogicStore((s) => s.watchedEdgeIds);
  const logicFamily = useLogicStore((s) => s.logicFamily);
  const setLogicFamily = useLogicStore((s) => s.setLogicFamily);
  const sweepInputs = useLogicStore((s) => s.sweepInputs);
  const resetClock = useLogicStore((s) => s.resetClock);
  const askAgentWithPrompt = useLogicStore((s) => s.askAgentWithPrompt);

  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null);

  const scopeRows = useMemo<ScopeRow[]>(() => {
    if (snapshots.length === 0) return [];
    const rows: ScopeRow[] = [];
    const latest = snapshots[snapshots.length - 1];

    // 1. Auto-populated primary single-bit signals (CLK, LEDs, buzzers)
    for (const sigName of Object.keys(latest.signals).slice(0, 8)) {
      const node = nodes.find((n) => n.data.label === sigName);
      rows.push({
        key: `sig:${sigName}`,
        label: sigName,
        kind: 'bit',
        nodeId: node?.id,
        values: snapshots.map((s) => s.signals[sigName] ?? 'X'),
      });
    }

    // 2. Multi-bit bus ribbons (8-bit displays, Hex, Registers, PC, ALU8)
    for (const busName of Object.keys(latest.busSignals ?? {}).slice(0, 4)) {
      const node = nodes.find((n) => n.data.label === busName);
      const busValues = snapshots.map((s) => s.busSignals?.[busName] ?? 0);
      rows.push({
        key: `bus:${busName}`,
        label: busName,
        kind: 'bus',
        nodeId: node?.id,
        values: busValues.map((b) => (b > 0 ? '1' : '0')),
        busValues,
      });
    }

    // 3. Explicitly watched nodes
    for (const nodeId of watchedNodeIds) {
      const node = nodes.find((n) => n.id === nodeId);
      if (!node) continue;
      const key = `wn:${node.id}`;
      if (rows.some((r) => r.label === node.data.label)) continue;
      rows.push({
        key,
        label: `★${node.data.label}`,
        kind: node.data.busValue !== undefined ? 'bus' : 'bit',
        nodeId: node.id,
        values: snapshots.map((s) => {
          const pins = s.nodeValues[node.id] ?? {};
          return pins.out ?? pins.in ?? pins.q ?? pins.res ?? 'X';
        }),
        busValues:
          node.data.busValue !== undefined
            ? snapshots.map((s) => s.nodeBusValues?.[node.id] ?? 0)
            : undefined,
      });
    }

    // 4. Explicitly watched internal wires
    for (const edgeId of watchedEdgeIds) {
      const e = edges.find((ed) => ed.id === edgeId);
      if (!e) continue;
      const sLbl = nodes.find((n) => n.id === e.source)?.data.label ?? e.source;
      const tLbl = nodes.find((n) => n.id === e.target)?.data.label ?? e.target;
      rows.push({
        key: `we:${edgeId}`,
        label: `${sLbl}→${tLbl}`,
        kind: 'bit',
        nodeId: e.source,
        values: snapshots.map((s) => s.edgeSignals?.[edgeId] ?? 'X'),
      });
    }

    return rows;
  }, [snapshots, nodes, edges, watchedNodeIds, watchedEdgeIds]);

  const activeRow =
    scopeRows.find((r) => r.key === selectedRowKey) ?? scopeRows[0] ?? null;

  const activeTelemetry = useMemo(() => {
    if (!activeRow) return null;
    return computeSignalTelemetry(
      activeRow.label,
      activeRow.values,
      logicFamily,
      nodes,
      edges,
      activeRow.nodeId
    );
  }, [activeRow, logicFamily, nodes, edges]);

  const explainRow = (row: ScopeRow) => {
    const tel = computeSignalTelemetry(row.label, row.values, logicFamily, nodes, edges, row.nodeId);
    const trace =
      row.kind === 'bus' && row.busValues
        ? row.busValues.map((b) => `0x${b.toString(16).toUpperCase()}`).join(' → ')
        : row.values.join('');
    askAgentWithPrompt(
      `Explain waveform for \`${row.label}\` (${tel.railLabel}, duty ${tel.dutyCyclePct}%, ↑${tel.risingEdges}/↓${tel.fallingEdges} edges, ~${tel.propagationDelayNs}ns delay / ${tel.logicDepth} stages). Trace: \`${trace}\`. Flag any anomaly.`
    );
  };

  const explainAllWaveforms = () => {
    const summary = scopeRows
      .slice(0, 6)
      .map((r) => {
        const tel = computeSignalTelemetry(r.label, r.values, logicFamily, nodes, edges, r.nodeId);
        return `\`${r.label}\`: ${tel.currentValue} (${tel.dutyCyclePct}% HIGH, ↑${tel.risingEdges}/↓${tel.fallingEdges})`;
      })
      .join(', ');
    askAgentWithPrompt(
      `Explain the captured Signal Scope waveforms (${snapshots.length} cycles, ${logicFamily} logic): ${summary}. Flag stuck-at-0, floating X, or missing transitions.`
    );
  };

  const totalW = Math.max(snapshots.length * COL_W, COL_W * 4);

  return (
    <div
      className={`shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] transition-[height] duration-150 ${
        open ? 'h-[214px]' : 'h-[30px]'
      }`}
    >
      {/* Scope Header Toolbar */}
      <div className="flex h-[30px] items-center justify-between gap-2 px-2.5">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <Waves className="h-3.5 w-3.5 shrink-0 text-[var(--signal-high)]" />
          <span className="truncate font-mono text-[10px] font-semibold tracking-wider uppercase">
            Signal Scope
          </span>
          <span className="rounded bg-[var(--bg-panel-muted)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--ink-muted)]">
            {activeSnapshotCycle !== null ? `REWIND T=${activeSnapshotCycle}` : `T=${clockCycle}`}
          </span>
        </button>

        <div className="flex items-center gap-1">
          {/* 3.3V CMOS | 5.0V TTL toggle */}
          <button
            type="button"
            onClick={() => setLogicFamily(logicFamily === '3.3V' ? '5.0V' : '3.3V')}
            title="Toggle logic rail voltage family"
            className="hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] sm:inline-flex"
          >
            {logicFamily}
          </button>

          {/* Combinational Sweep Inputs Testbench */}
          <button
            type="button"
            onClick={sweepInputs}
            title="Sweep up to 16 input combinations (T0..T15)"
            className="flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-primary)] hover:border-[var(--signal-high)] hover:text-[var(--signal-high)]"
          >
            <Zap className="h-3 w-3 text-[var(--signal-high)]" />
            <span className="hidden sm:inline">Sweep</span>
          </button>

          {/* Reset */}
          <button
            type="button"
            onClick={resetClock}
            title="Reset waveform & switch states"
            className="hidden h-5 w-5 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] sm:flex"
          >
            <RotateCcw className="h-3 w-3" />
          </button>

          {/* Explain Waveform with AI Agent */}
          <button
            type="button"
            onClick={explainAllWaveforms}
            title="Send captured waveforms & telemetry to AI Agent"
            className="flex items-center gap-1 rounded bg-[var(--signal-high-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--signal-high)] hover:opacity-90"
          >
            <Sparkles className="h-3 w-3" />
            <span className="hidden md:inline">Explain Waveform</span>
          </button>

          <button
            type="button"
            onClick={() => setOpen(!open)}
            className="rounded p-0.5 text-[var(--ink-muted)] hover:bg-[var(--bg-panel-muted)]"
          >
            {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="flex h-[184px] flex-col border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          {/* Waveform Grid */}
          <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto">
            {scopeRows.length > 0 ? (
              <div className="min-w-max">
                {/* Cycle header row (click to rewind) */}
                <div className="sticky top-0 z-20 flex border-b border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                  <div className="sticky left-0 z-30 flex w-28 shrink-0 items-center border-r border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-1 font-mono text-[9.5px] font-semibold text-[var(--ink-muted)]">
                    SIGNAL ({scopeRows.length})
                  </div>
                  {snapshots.map((snap) => {
                    const isActive =
                      activeSnapshotCycle === snap.cycle ||
                      (activeSnapshotCycle === null && snap.cycle === clockCycle);
                    return (
                      <button
                        key={snap.cycle}
                        type="button"
                        onClick={() => rewindToCycle(snap.cycle)}
                        style={{ width: COL_W }}
                        title={`Rewind canvas to cycle T=${snap.cycle}`}
                        className={`shrink-0 border-r border-[var(--border-subtle)]/70 py-1 text-center font-mono text-[10px] font-semibold transition-colors hover:bg-[var(--signal-high-bg)] ${
                          isActive
                            ? 'bg-[var(--signal-high-bg)] text-[var(--signal-high)]'
                            : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        T{snap.cycle}
                      </button>
                    );
                  })}
                </div>

                {/* Single-bit stepped waves & Multi-bit hex bus ribbons */}
                {scopeRows.map((row) => {
                  const isSelected = activeRow?.key === row.key;
                  const segs = row.kind === 'bit' ? buildBitSegments(row.values) : [];

                  return (
                    <div
                      key={row.key}
                      onClick={() => setSelectedRowKey(row.key)}
                      style={{ height: ROW_H }}
                      className={`flex cursor-pointer border-b border-[var(--border-subtle)]/60 last:border-b-0 ${
                        isSelected ? 'bg-[var(--signal-high-bg)]/35' : 'hover:bg-[var(--bg-panel-muted)]/40'
                      }`}
                    >
                      <div className="sticky left-0 z-10 flex w-28 shrink-0 items-center justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 font-mono text-[10px] font-semibold text-[var(--ink-primary)]">
                        <span className="truncate">{row.label}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            explainRow(row);
                          }}
                          title={`Explain ${row.label}`}
                          className="ml-1 rounded p-0.5 text-[var(--ink-muted)] hover:bg-[var(--signal-high-bg)] hover:text-[var(--signal-high)]"
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                        </button>
                      </div>

                      <div className="relative" style={{ width: totalW, height: ROW_H }}>
                        <svg width={totalW} height={ROW_H} viewBox={`0 0 ${totalW} ${ROW_H}`} className="block">
                          {snapshots.map((snap, idx) => (
                            <line
                              key={`g-${snap.cycle}`}
                              x1={idx * COL_W}
                              y1={0}
                              x2={idx * COL_W}
                              y2={ROW_H}
                              stroke="var(--border-subtle)"
                              strokeWidth="0.7"
                            />
                          ))}

                          {row.kind === 'bit'
                            ? segs.map((seg, idx) => (
                                <path
                                  key={idx}
                                  d={seg.d}
                                  fill="none"
                                  stroke={seg.stroke}
                                  strokeWidth={seg.width}
                                  strokeDasharray={seg.dashed ? '4 3' : undefined}
                                  strokeLinecap="square"
                                />
                              ))
                            : (row.busValues ?? []).map((bv, idx) => {
                                const x0 = idx * COL_W + 2;
                                const x1 = (idx + 1) * COL_W - 2;
                                const hex = `0x${bv.toString(16).toUpperCase().padStart(2, '0')}`;
                                return (
                                  <g key={`b-${idx}`}>
                                    <polygon
                                      points={`${x0},${Y_MID} ${x0 + 5},${Y_HIGH} ${x1 - 5},${Y_HIGH} ${x1},${Y_MID} ${x1 - 5},${Y_LOW} ${x0 + 5},${Y_LOW}`}
                                      fill="var(--signal-high-bg)"
                                      stroke="var(--signal-high)"
                                      strokeWidth="1.2"
                                    />
                                    <text
                                      x={(x0 + x1) / 2}
                                      y={Y_MID + 3.2}
                                      textAnchor="middle"
                                      fontFamily="var(--font-mono)"
                                      fontSize="8.5"
                                      fontWeight="600"
                                      fill="var(--ink-primary)"
                                    >
                                      {hex}
                                    </text>
                                  </g>
                                );
                              })}
                        </svg>

                        {/* Click-to-rewind overlays */}
                        <div className="absolute inset-0 flex">
                          {snapshots.map((snap, idx) => (
                            <button
                              key={`hit-${snap.cycle}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedRowKey(row.key);
                                rewindToCycle(snap.cycle);
                              }}
                              style={{ width: COL_W, height: ROW_H }}
                              title={`T=${snap.cycle} ${row.label} (click to rewind)`}
                              className="shrink-0 hover:bg-[var(--signal-high)]/10"
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex h-full items-center justify-center px-4">
                <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                  Click <strong>Step Clock</strong> or <strong>Sweep</strong> to capture output waveforms.
                </p>
              </div>
            )}
          </div>

          {/* Live Signal Telemetry Strip */}
          {activeTelemetry && (
            <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 font-mono text-[10px]">
              <span className="font-semibold text-[var(--ink-primary)]">
                {activeTelemetry.name}
              </span>
              <span
                className="font-semibold"
                style={{
                  color:
                    activeTelemetry.currentValue === '1'
                      ? 'var(--signal-high)'
                      : activeTelemetry.currentValue === '0'
                        ? 'var(--ink-secondary)'
                        : 'var(--signal-error)',
                }}
              >
                {activeTelemetry.railLabel}
              </span>
              <span className="text-[var(--ink-secondary)]">
                Duty: <strong className="text-[var(--ink-primary)]">{activeTelemetry.dutyCyclePct}%</strong>
              </span>
              <span className="text-[var(--ink-secondary)]">
                Edges: <strong className="text-[var(--ink-primary)]">↑{activeTelemetry.risingEdges} ↓{activeTelemetry.fallingEdges}</strong>
              </span>
              <span className="hidden text-[var(--ink-secondary)] sm:inline">
                Freq: <strong className="text-[var(--ink-primary)]">{activeTelemetry.frequencyHz} Hz</strong>
              </span>
              <span className="hidden text-[var(--ink-secondary)] md:inline">
                Delay: <strong className="text-[var(--ink-primary)]">{activeTelemetry.logicDepth} stages · ~{activeTelemetry.propagationDelayNs} ns</strong>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
