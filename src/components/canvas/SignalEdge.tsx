'use client';

import { memo, useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import { useLogicStore } from '@/store/useLogicStore';
import type { LogicEdge } from '@/types/circuit';

function SignalEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<LogicEdge>) {
  const [hovered, setHovered] = useState(false);
  const runWhatIf = useLogicStore((s) => s.runWhatIf);
  const clearWhatIf = useLogicStore((s) => s.clearWhatIf);
  const isWatched = useLogicStore((s) => s.watchedEdgeIds.includes(id));
  const toggleWatchEdge = useLogicStore((s) => s.toggleWatchEdge);

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 6,
  });

  const val = data?.value ?? 'X';
  const isDiffRemove = data?.diffStatus === 'remove';
  const isDiffAdd = data?.diffStatus === 'add';
  const isBlast = Boolean(data?.blastRadius);
  const isLowConf = Boolean(data?.lowConfidence);
  const hasFault = Boolean(data?.forcedFault);

  let stroke = 'var(--signal-low)';
  let strokeWidth = 1.9;
  let extraClass = '';
  let strokeDasharray: string | undefined;

  if (isDiffRemove) {
    stroke = 'var(--diff-remove)';
    strokeWidth = 2.4;
    extraClass = 'edge-diff-remove';
  } else if (isDiffAdd) {
    stroke = 'var(--diff-add)';
    strokeWidth = 2.6;
  } else if (isBlast || isLowConf || hasFault) {
    stroke = 'var(--blast-amber)';
    strokeWidth = 2.5;
  } else if (val === 'E') {
    stroke = 'var(--signal-error)';
    strokeWidth = 2.6;
  } else if (val === 'X') {
    stroke = 'var(--signal-error)';
    strokeWidth = 2.1;
    strokeDasharray = '5 4';
  } else if (val === '1') {
    stroke = 'var(--signal-high)';
    strokeWidth = 2.2;
  }

  if (selected || hovered) {
    strokeWidth += 0.8;
  }

  return (
    <>
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={14}
        className="cursor-pointer"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      />
      <BaseEdge
        id={id}
        path={edgePath}
        className={extraClass}
        style={{
          stroke,
          strokeWidth,
          strokeDasharray,
          strokeOpacity: isDiffAdd ? 0.78 : 1,
          transition: 'stroke 120ms ease, stroke-width 120ms ease',
        }}
      />
      {(hovered || selected || isWatched || isBlast || hasFault || isDiffRemove || isDiffAdd) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className="nodrag nopan flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold shadow-sm"
          >
            <span
              style={{
                color: isDiffRemove
                  ? 'var(--diff-remove)'
                  : isDiffAdd
                    ? 'var(--diff-add)'
                    : isBlast || hasFault
                      ? 'var(--blast-amber)'
                      : val === '1'
                        ? 'var(--signal-high)'
                        : val === 'E'
                          ? 'var(--signal-error)'
                          : 'var(--ink-secondary)',
              }}
            >
              {isDiffRemove
                ? '− DEL'
                : isDiffAdd
                  ? '+ ADD'
                  : hasFault
                    ? `SA:${data?.forcedFault}`
                    : `SIG:${val}`}
            </span>

            {!isDiffRemove && !isDiffAdd && (hovered || selected || hasFault) && (
              <div className="ml-0.5 flex items-center gap-0.5 border-l border-[var(--border-subtle)] pl-1">
                {hasFault ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      clearWhatIf();
                    }}
                    title="Clear forced fault"
                    className="rounded px-1 text-[9px] text-[var(--blast-amber)] hover:bg-[var(--blast-amber-bg)]"
                  >
                    CLR
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        runWhatIf('edge', id, '0');
                      }}
                      title="What-If: force stuck at 0"
                      className="rounded px-1 text-[9px] text-[var(--ink-secondary)] hover:bg-[var(--blast-amber-bg)] hover:text-[var(--blast-amber)]"
                    >
                      F0
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        runWhatIf('edge', id, '1');
                      }}
                      title="What-If: force stuck at 1"
                      className="rounded px-1 text-[9px] text-[var(--ink-secondary)] hover:bg-[var(--blast-amber-bg)] hover:text-[var(--blast-amber)]"
                    >
                      F1
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        runWhatIf('edge', id, 'X');
                      }}
                      title="What-If: Open Wire (floating X)"
                      className="rounded px-1 text-[9px] text-[var(--ink-secondary)] hover:bg-[var(--blast-amber-bg)] hover:text-[var(--blast-amber)]"
                    >
                      FX
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleWatchEdge(id);
                      }}
                      title={isWatched ? 'Remove from Signal Scope' : 'Watch in Signal Scope'}
                      className={`rounded px-1 text-[9px] ${
                        isWatched
                          ? 'bg-[var(--signal-high-bg)] font-bold text-[var(--signal-high)]'
                          : 'text-[var(--ink-secondary)] hover:bg-[var(--signal-high-bg)] hover:text-[var(--signal-high)]'
                      }`}
                    >
                      {isWatched ? '●W' : '+W'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const SignalEdge = memo(SignalEdgeComponent);
