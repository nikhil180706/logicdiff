'use client';

import { memo } from 'react';
import { Handle, NodeToolbar, Position, type NodeProps } from '@xyflow/react';
import { Copy, RotateCw, Sparkles, Trash2 } from 'lucide-react';
import { COMPONENT_CATALOG } from '@/lib/components-catalog';
import { useLogicStore } from '@/store/useLogicStore';
import type { LogicNode } from '@/types/circuit';
import { GateSvg } from './GateSvg';

const IC_KINDS = new Set([
  'dip4',
  'const_byte',
  'rgb_led',
  'buzzer',
  'mux',
  'mux4',
  'demux2',
  'dec2to4',
  'shifter',
  'half_adder',
  'full_adder',
  'alu4',
  'alu8',
  'comparator',
  'sr_latch',
  'dff',
  'jkff',
  'tff',
  'reg4',
  'reg8',
  'counter',
  'ram',
  'rom',
  'hex7seg',
  'display8bit',
  'control_unit',
  'inst_decoder',
]);

function GateNodeComponent({ id, data, selected }: NodeProps<LogicNode>) {
  const spec = COMPONENT_CATALOG[data.kind];
  const isIcBlock = IC_KINDS.has(data.kind);

  const rotateNode = useLogicStore((s) => s.rotateNode);
  const duplicateNode = useLogicStore((s) => s.duplicateNode);
  const deleteNode = useLogicStore((s) => s.deleteNode);
  const setExplainNodeId = useLogicStore((s) => s.setExplainNodeId);
  const toggleSwitchNode = useLogicStore((s) => s.toggleSwitchNode);
  const handlePinTap = useLogicStore((s) => s.handlePinTap);
  const pendingWireSource = useLogicStore((s) => s.pendingWireSource);

  const displayVal =
    data.kind === 'switch' || data.kind === 'clock' || data.kind === 'button'
      ? data.value ?? data.pinValues?.out ?? '0'
      : data.kind === 'vcc'
        ? '1'
        : data.kind === 'gnd'
          ? '0'
          : data.kind === 'probe'
            ? data.pinValues?.out ?? data.pinValues?.in ?? 'X'
            : data.kind === 'led' || data.kind === 'buzzer'
              ? data.pinValues?.in ?? 'X'
              : '0';

  const borderStyle =
    data.diffStatus === 'remove'
      ? 'ring-2 ring-[var(--diff-remove)] ring-dashed opacity-75'
      : data.diffStatus === 'add'
        ? 'ring-2 ring-[var(--diff-add)] bg-[var(--diff-add-bg)]/40'
        : data.blastRadius
          ? 'ring-2 ring-[var(--blast-amber)]'
          : data.lowConfidence
            ? 'ring-2 ring-[var(--blast-amber)]'
            : selected
              ? 'ring-1.5 ring-[var(--focus-ring)]'
              : '';

  return (
    <div
      className={`group relative rounded-md transition-shadow ${borderStyle}`}
      style={{ width: spec.width, height: spec.height }}
      onClick={(e) => {
        if (data.kind === 'switch' || data.kind === 'button' || data.kind === 'dip4') {
          e.stopPropagation();
          toggleSwitchNode(id);
        }
      }}
    >
      {/* Inline contextual NodeToolbar */}
      <NodeToolbar
        isVisible={selected}
        position={Position.Top}
        offset={8}
        className="flex items-center gap-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 shadow-sm"
      >
        <button
          type="button"
          onClick={() => rotateNode(id)}
          title="Rotate 90°"
          className="flex h-6 w-6 items-center justify-center rounded text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)]"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => duplicateNode(id)}
          title="Duplicate"
          className="flex h-6 w-6 items-center justify-center rounded text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)]"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setExplainNodeId(id)}
          title="Explain with AI"
          className="flex h-6 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-[var(--signal-high)] hover:bg-[var(--signal-high-bg)]"
        >
          <Sparkles className="h-3 w-3" />
          <span className="hidden sm:inline">Explain</span>
        </button>
        <div className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" />
        <button
          type="button"
          onClick={() => deleteNode(id)}
          title="Delete"
          className="flex h-6 w-6 items-center justify-center rounded text-[var(--ink-secondary)] hover:bg-[var(--diff-remove-bg)] hover:text-[var(--diff-remove)]"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </NodeToolbar>

      {/* Visual body */}
      <div
        className={`relative h-full w-full ${data.kind === 'switch' ? 'cursor-pointer' : ''}`}
        style={{
          transform: data.rotation ? `rotate(${data.rotation}deg)` : undefined,
        }}
      >
        <GateSvg kind={data.kind} value={displayVal} />

        {/* IC block internal title & crisp monospace pin labels */}
        {isIcBlock && (
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pt-1">
              <span className="font-mono text-[9.5px] font-semibold tracking-wider text-[var(--ink-primary)]">
                {spec.shortName}
              </span>
              {data.busValue !== undefined && (
                <span className="mt-0.5 rounded bg-[var(--bg-panel)] px-1 font-mono text-[8.5px] font-semibold text-[var(--signal-high)]">
                  0x{data.busValue.toString(16).toUpperCase()}
                </span>
              )}
            </div>
            {spec.inputs.map((pin) => (
              <span
                key={`il-${pin.id}`}
                style={{ top: `${pin.offset * 100}%` }}
                className="absolute left-[9px] -translate-y-1/2 font-mono text-[7.5px] font-medium leading-none text-[var(--ink-secondary)]"
              >
                {pin.label}
              </span>
            ))}
            {spec.outputs.map((pin) => (
              <span
                key={`ol-${pin.id}`}
                style={{ top: `${pin.offset * 100}%` }}
                className="absolute right-[9px] -translate-y-1/2 font-mono text-[7.5px] font-medium leading-none text-[var(--ink-secondary)]"
              >
                {pin.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Component label underneath */}
      <div className="pointer-events-none absolute -bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[9px] font-medium tracking-tight text-[var(--ink-muted)]">
        {data.label}
      </div>

      {/* Input Handles (with touch-friendly Tap-to-Wire + crimson X/E warning dots) */}
      {spec.inputs.map((pin) => {
        const isPending =
          pendingWireSource?.nodeId === id && pendingWireSource?.handleId === pin.id;
        const val = data.pinValues?.[pin.id] ?? 'X';
        const isFloatingOrErr = val === 'X' || val === 'E';
        return (
          <Handle
            key={pin.id}
            id={pin.id}
            type="target"
            position={Position.Left}
            onClick={(e) => {
              e.stopPropagation();
              handlePinTap(id, pin.id, 'input');
            }}
            style={{
              top: `${pin.offset * 100}%`,
              width: 9,
              height: 9,
              background: isPending
                ? 'var(--blast-amber)'
                : isFloatingOrErr
                  ? 'var(--signal-error)'
                  : val === '1'
                    ? 'var(--signal-high)'
                    : undefined,
              boxShadow: isFloatingOrErr ? '0 0 0 2.5px rgba(220, 38, 38, 0.28)' : undefined,
            }}
            className="logic-pin-hitbox !left-[-4px]"
            title={
              val === 'X'
                ? `${pin.label}: Floating input (X)`
                : val === 'E'
                  ? `${pin.label}: Contention error (E)`
                  : `${pin.label} (${val})`
            }
          />
        );
      })}

      {/* Output Handles (with touch-friendly Tap-to-Wire) */}
      {spec.outputs.map((pin) => {
        const isPending =
          pendingWireSource?.nodeId === id && pendingWireSource?.handleId === pin.id;
        const val = data.pinValues?.[pin.id] ?? 'X';
        return (
          <Handle
            key={pin.id}
            id={pin.id}
            type="source"
            position={Position.Right}
            onClick={(e) => {
              e.stopPropagation();
              handlePinTap(id, pin.id, 'output');
            }}
            style={{
              top: `${pin.offset * 100}%`,
              width: 9,
              height: 9,
              background: isPending
                ? 'var(--blast-amber)'
                : val === '1'
                  ? 'var(--signal-high)'
                  : val === 'E'
                    ? 'var(--signal-error)'
                    : undefined,
            }}
            className="logic-pin-hitbox !right-[-4px]"
            title={`${pin.label} (${val})`}
          />
        );
      })}
    </div>
  );
}

export const GateNode = memo(GateNodeComponent);
