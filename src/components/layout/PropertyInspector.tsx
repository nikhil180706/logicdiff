'use client';

import { useState } from 'react';
import { Box, Copy, Eye, RotateCw, Sparkles, Trash2, Zap } from 'lucide-react';
import { COMPONENT_CATALOG } from '@/lib/components-catalog';
import { DEFAULT_RAM_TABLE, DEFAULT_ROM_TABLE } from '@/lib/simulator';
import { useLogicStore } from '@/store/useLogicStore';
import type { LogicNode } from '@/types/circuit';

const BUS_EDITABLE_KINDS = new Set(['const_byte', 'dip4', 'reg4', 'reg8', 'counter']);

export function PropertyInspector({ selectedNode }: { selectedNode: LogicNode | undefined }) {
  const [icName, setIcName] = useState('');
  const nodes = useLogicStore((s) => s.nodes);
  const sequentialState = useLogicStore((s) => s.sequentialState);
  const updateNodeLabel = useLogicStore((s) => s.updateNodeLabel);
  const updateNodeBusValue = useLogicStore((s) => s.updateNodeBusValue);
  const updateMemoryByte = useLogicStore((s) => s.updateMemoryByte);
  const packageSelectionAsIC = useLogicStore((s) => s.packageSelectionAsIC);
  const rotateNode = useLogicStore((s) => s.rotateNode);
  const duplicateNode = useLogicStore((s) => s.duplicateNode);
  const deleteNode = useLogicStore((s) => s.deleteNode);
  const runWhatIf = useLogicStore((s) => s.runWhatIf);
  const clearWhatIf = useLogicStore((s) => s.clearWhatIf);
  const setRightDockTab = useLogicStore((s) => s.setRightDockTab);
  const watchedNodeIds = useLogicStore((s) => s.watchedNodeIds);
  const toggleWatchNode = useLogicStore((s) => s.toggleWatchNode);

  const selectedCount = nodes.filter((n) => n.selected).length;

  // Determine live PC address for highlighting RAM/ROM active row
  const pcNode = nodes.find((n) => n.data.kind === 'counter');
  const activePcAddr = pcNode?.data.busValue !== undefined ? pcNode.data.busValue & 0x0f : null;

  if (!selectedNode) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <p className="text-xs font-medium text-[var(--ink-primary)]">No component selected</p>
        <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-muted)]">
          Click any gate, switch, register, RAM/ROM, or IC on the canvas to inspect live pins, edit hex memory, or inject a forced fault.
        </p>
      </div>
    );
  }

  const spec = COMPONENT_CATALOG[selectedNode.data.kind];
  const isBusEditable = BUS_EDITABLE_KINDS.has(selectedNode.data.kind);
  const isMemory = selectedNode.data.kind === 'ram' || selectedNode.data.kind === 'rom';
  const hasFault = Boolean(selectedNode.data.forcedFault);

  const memBytes = isMemory
    ? sequentialState[selectedNode.id]?.ram ??
      (selectedNode.data.kind === 'rom' ? DEFAULT_ROM_TABLE : DEFAULT_RAM_TABLE)
    : [];

  return (
    <div className="flex-1 space-y-3 overflow-y-auto p-3">
      {/* Header card */}
      <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--signal-high)] uppercase">
            {spec.name}
          </span>
          <span className="rounded bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--ink-muted)]">
            {selectedNode.id}
          </span>
        </div>
        <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">{spec.description}</p>
      </div>

      {/* Package Selection as Custom IC (when 2+ nodes selected) */}
      {selectedCount >= 2 && (
        <div className="space-y-1.5 rounded-md border border-[var(--signal-high)]/40 bg-[var(--signal-high-bg)] p-2.5">
          <div className="flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--signal-high)]">
            <Box className="h-3 w-3" />
            {selectedCount} COMPONENTS SELECTED
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={icName}
              onChange={(e) => setIcName(e.target.value)}
              placeholder="Custom IC name..."
              className="h-7 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 text-xs text-[var(--ink-primary)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                packageSelectionAsIC(icName);
                setIcName('');
              }}
              className="shrink-0 rounded bg-[var(--signal-high)] px-2.5 py-1 text-[10px] font-medium text-white hover:opacity-90"
            >
              Package IC
            </button>
          </div>
        </div>
      )}

      {/* Label editor */}
      <div className="space-y-1">
        <label
          htmlFor="prop-node-label"
          className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase"
        >
          Component Label
        </label>
        <input
          id="prop-node-label"
          type="text"
          value={selectedNode.data.label}
          onChange={(e) => updateNodeLabel(selectedNode.id, e.target.value)}
          className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel-muted)] px-2.5 font-mono text-xs text-[var(--ink-primary)] focus:border-[var(--focus-ring)] focus:outline-none"
        />
      </div>

      {/* Bus value editor (hex/dec) */}
      {isBusEditable && (
        <div className="space-y-1">
          <label
            htmlFor="prop-bus-value"
            className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase"
          >
            Bus Value (0–255)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="prop-bus-value"
              type="number"
              min={0}
              max={255}
              value={selectedNode.data.busValue ?? 0}
              onChange={(e) => updateNodeBusValue(selectedNode.id, Number(e.target.value))}
              className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel-muted)] px-2.5 font-mono text-xs text-[var(--ink-primary)] focus:border-[var(--focus-ring)] focus:outline-none"
            />
            <span className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs font-semibold text-[var(--signal-high)]">
              0x{(selectedNode.data.busValue ?? 0).toString(16).toUpperCase().padStart(2, '0')}
            </span>
          </div>
        </div>
      )}

      {/* Interactive 16-Row RAM/ROM Hex & Live PC Viewer */}
      {isMemory && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              {selectedNode.data.kind.toUpperCase()} Hex Editor (16B)
            </span>
            {activePcAddr !== null && (
              <span className="rounded bg-[var(--signal-high-bg)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--signal-high)]">
                PC=0x{activePcAddr.toString(16).toUpperCase()}
              </span>
            )}
          </div>
          <div className="max-h-56 overflow-y-auto rounded-md border border-[var(--border-subtle)]">
            <table className="w-full border-collapse font-mono text-[10.5px]">
              <thead className="sticky top-0 bg-[var(--bg-panel-muted)]">
                <tr>
                  <th className="border-b border-[var(--border-subtle)] px-2 py-1 text-left text-[9.5px] text-[var(--ink-muted)]">
                    ADDR
                  </th>
                  <th className="border-b border-[var(--border-subtle)] px-2 py-1 text-left text-[9.5px] text-[var(--ink-muted)]">
                    HEX
                  </th>
                  <th className="border-b border-[var(--border-subtle)] px-2 py-1 text-right text-[9.5px] text-[var(--ink-muted)]">
                    DEC
                  </th>
                </tr>
              </thead>
              <tbody>
                {memBytes.slice(0, 16).map((byte, addr) => {
                  const isActiveRow = activePcAddr === addr;
                  return (
                    <tr
                      key={addr}
                      className={`border-b border-[var(--border-subtle)]/50 last:border-b-0 ${
                        isActiveRow ? 'bg-[var(--signal-high-bg)]' : ''
                      }`}
                    >
                      <td
                        className={`px-2 py-1 font-semibold ${
                          isActiveRow ? 'text-[var(--signal-high)]' : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        0x{addr.toString(16).toUpperCase().padStart(2, '0')}
                        {isActiveRow ? ' ◀' : ''}
                      </td>
                      <td className="px-2 py-0.5">
                        <input
                          type="text"
                          maxLength={2}
                          defaultValue={byte.toString(16).toUpperCase().padStart(2, '0')}
                          key={`${selectedNode.id}-${addr}-${byte}`}
                          onBlur={(e) => {
                            const parsed = parseInt(e.target.value, 16);
                            if (!Number.isNaN(parsed)) {
                              updateMemoryByte(selectedNode.id, addr, parsed);
                            }
                          }}
                          className="w-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1 py-0.5 text-center font-mono text-[10px] font-semibold text-[var(--ink-primary)] uppercase focus:border-[var(--signal-high)] focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1 text-right text-[var(--ink-muted)]">{byte}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Live Pin States */}
      <div className="space-y-1.5">
        <div className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
          Live Pin States
        </div>
        <div className="overflow-hidden rounded-md border border-[var(--border-subtle)]">
          <table className="w-full border-collapse font-mono text-[11px]">
            <tbody>
              {[...spec.inputs, ...spec.outputs].map((pin) => {
                const val = selectedNode.data.pinValues?.[pin.id] ?? 'X';
                return (
                  <tr
                    key={pin.id}
                    className="border-b border-[var(--border-subtle)]/60 last:border-b-0"
                  >
                    <td className="bg-[var(--bg-canvas)] px-2 py-1 text-[var(--ink-secondary)]">
                      {pin.label}
                    </td>
                    <td className="px-2 py-1 text-[10px] text-[var(--ink-muted)] uppercase">
                      {pin.direction}
                    </td>
                    <td
                      className="px-2 py-1 text-right font-semibold"
                      style={{
                        color:
                          val === '1'
                            ? 'var(--signal-high)'
                            : val === 'E'
                              ? 'var(--signal-error)'
                              : val === 'X'
                                ? 'var(--signal-error)'
                                : 'var(--ink-secondary)',
                      }}
                    >
                      {val}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fault Injection / What-If */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1 font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
          <Zap className="h-3 w-3 text-[var(--blast-amber)]" />
          What-If Fault Override
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(['0', '1', 'X'] as const).map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => runWhatIf('node', selectedNode.id, val)}
              className={`rounded-md border px-2 py-1.5 font-mono text-[10px] font-semibold transition-colors ${
                selectedNode.data.forcedFault === val
                  ? 'border-[var(--blast-amber)] bg-[var(--blast-amber-bg)] text-[var(--blast-amber)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:border-[var(--blast-amber)]'
              }`}
            >
              {val === 'X' ? 'Open X' : `Stuck ${val}`}
            </button>
          ))}
        </div>
        {hasFault && (
          <button
            type="button"
            onClick={clearWhatIf}
            className="w-full rounded-md border border-[var(--blast-amber)]/50 bg-[var(--blast-amber-bg)] py-1 text-[10px] font-medium text-[var(--blast-amber)]"
          >
            Clear Forced Fault
          </button>
        )}
      </div>

      {/* Watch in Scope Toggle */}
      <button
        type="button"
        onClick={() => toggleWatchNode(selectedNode.id)}
        className={`flex w-full items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
          watchedNodeIds.includes(selectedNode.id)
            ? 'border-[var(--signal-high)] bg-[var(--signal-high-bg)] text-[var(--signal-high)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--signal-high)]'
        }`}
      >
        <Eye className="h-3.5 w-3.5" />
        {watchedNodeIds.includes(selectedNode.id) ? 'Watching in Signal Scope' : 'Watch in Scope'}
      </button>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-1.5 border-t border-[var(--border-subtle)] pt-3">
        <button
          type="button"
          onClick={() => rotateNode(selectedNode.id)}
          className="flex items-center justify-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1.5 text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
        >
          <RotateCw className="h-3.5 w-3.5" /> Rotate
        </button>
        <button
          type="button"
          onClick={() => duplicateNode(selectedNode.id)}
          className="flex items-center justify-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1.5 text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
        >
          <Copy className="h-3.5 w-3.5" /> Duplicate
        </button>
        <button
          type="button"
          onClick={() => setRightDockTab('agent')}
          className="flex items-center justify-center gap-1 rounded-md bg-[var(--signal-high-bg)] px-2 py-1.5 text-[11px] font-medium text-[var(--signal-high)] hover:opacity-90"
        >
          <Sparkles className="h-3.5 w-3.5" /> Ask AI
        </button>
        <button
          type="button"
          onClick={() => deleteNode(selectedNode.id)}
          className="flex items-center justify-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1.5 text-[11px] font-medium text-[var(--diff-remove)] hover:bg-[var(--diff-remove-bg)]"
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
      </div>
    </div>
  );
}
