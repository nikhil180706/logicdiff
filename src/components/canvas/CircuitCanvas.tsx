'use client';

import { useCallback, useEffect, useMemo, useRef, type DragEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeTypes,
  type NodeTypes,
} from '@xyflow/react';
import {
  Check,
  Map as MapIcon,
  Maximize2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  SkipBack,
  SkipForward,
  Undo2,
  Workflow,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { applyOrthogonalLayout } from '@/lib/auto-layout';
import { useLogicStore } from '@/store/useLogicStore';
import type { ComponentKind } from '@/types/circuit';
import { GateNode } from './GateNode';
import { SignalEdge } from './SignalEdge';

function CanvasInner() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, zoomIn, zoomOut, fitView } = useReactFlow();

  const nodes = useLogicStore((s) => s.nodes);
  const edges = useLogicStore((s) => s.edges);
  const onNodesChange = useLogicStore((s) => s.onNodesChange);
  const onEdgesChange = useLogicStore((s) => s.onEdgesChange);
  const onConnect = useLogicStore((s) => s.onConnect);
  const addComponentNode = useLogicStore((s) => s.addComponentNode);
  const clearPendingWire = useLogicStore((s) => s.clearPendingWire);
  const pendingWireSource = useLogicStore((s) => s.pendingWireSource);

  const clockCycle = useLogicStore((s) => s.clockCycle);
  const clockPlaying = useLogicStore((s) => s.clockPlaying);
  const stepClock = useLogicStore((s) => s.stepClock);
  const stepBackClock = useLogicStore((s) => s.stepBackClock);
  const toggleClockPlay = useLogicStore((s) => s.toggleClockPlay);
  const resetClock = useLogicStore((s) => s.resetClock);
  const undo = useLogicStore((s) => s.undo);
  const redo = useLogicStore((s) => s.redo);
  const canUndo = useLogicStore((s) => s.historyPast.length > 0);
  const canRedo = useLogicStore((s) => s.historyFuture.length > 0);
  const minimapOpen = useLogicStore((s) => s.minimapOpen);
  const setMinimapOpen = useLogicStore((s) => s.setMinimapOpen);
  const setActivePreset = useLogicStore((s) => s.setActivePreset);
  const setCommandPaletteOpen = useLogicStore((s) => s.setCommandPaletteOpen);

  const activeDiff = useLogicStore((s) => s.activeDiff);
  const activePreset = useLogicStore((s) => s.activePreset);
  const focusNonce = useLogicStore((s) => s.focusNonce);
  const acceptDiff = useLogicStore((s) => s.acceptDiff);
  const rejectDiff = useLogicStore((s) => s.rejectDiff);
  const setStatusMessage = useLogicStore((s) => s.setStatusMessage);

  // Auto-center canvas cleanly with bottom clearance for Clock pill
  useEffect(() => {
    const t = setTimeout(
      () => fitView({ padding: 0.24, maxZoom: 0.92, duration: 240 }),
      60
    );
    return () => clearTimeout(t);
  }, [activePreset, focusNonce, fitView]);

  const handleAutoLayout = useCallback(async () => {
    const laidOut = await applyOrthogonalLayout(nodes, edges);
    useLogicStore.setState({ nodes: laidOut });
    setTimeout(() => fitView({ padding: 0.25, duration: 220 }), 40);
    setStatusMessage('Applied ELKjs orthogonal auto-layout');
  }, [nodes, edges, fitView, setStatusMessage]);

  const nodeTypes = useMemo<NodeTypes>(() => ({ gate: GateNode }), []);
  const edgeTypes = useMemo<EdgeTypes>(() => ({ signal: SignalEdge }), []);

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      const kind = event.dataTransfer.getData('application/logicdiff-kind') as ComponentKind;
      if (!kind) return;
      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      addComponentNode(kind, position);
    },
    [screenToFlowPosition, addComponentNode]
  );

  return (
    <div ref={wrapperRef} className="relative h-full w-full bg-[var(--bg-canvas)]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onPaneClick={clearPendingWire}
        onDragOver={onDragOver}
        onDrop={onDrop}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={{ type: 'signal' }}
        snapToGrid
        snapGrid={[12, 12]}
        fitView
        fitViewOptions={{ padding: 0.24, maxZoom: 0.92 }}
        minZoom={0.25}
        maxZoom={2.5}
        panOnScroll
        panOnDrag={[1, 2]}
        selectionOnDrag
        deleteKeyCode={['Backspace', 'Delete']}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1.25}
          color="var(--grid-dot)"
        />
        {minimapOpen && (
          <MiniMap
            pannable
            zoomable
            className="!rounded-md !border !border-[var(--border-subtle)] !bg-[var(--bg-elevated)]"
            nodeColor="var(--signal-high)"
            maskColor="rgba(15, 23, 42, 0.08)"
          />
        )}
      </ReactFlow>

      {/* Empty Canvas Quick-Start Card */}
      {nodes.length === 0 && (
        <div className="pointer-events-auto absolute inset-0 z-10 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-center shadow-sm">
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Blank Circuit Canvas
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Drag any gate from the left rail, or jump straight into a workflow:
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setActivePreset('broken-adder')}
                className="rounded-md bg-[var(--ink-primary)] px-2.5 py-2 text-xs font-medium text-[var(--bg-panel)] hover:opacity-90"
              >
                4-Bit Adder
              </button>
              <button
                type="button"
                onClick={() => setActivePreset('live-cpu')}
                className="rounded-md border border-[var(--border-subtle)] px-2.5 py-2 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
              >
                Live 8-Bit CPU
              </button>
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="col-span-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel-muted)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                Press ⌘/Ctrl + K to add gates or run AI
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tap-to-Wire indicator badge (touch/mobile) */}
      {pendingWireSource && (
        <div className="pointer-events-auto absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--blast-amber)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium text-[var(--ink-primary)] shadow-sm">
          <span className="h-2 w-2 rounded-full bg-[var(--blast-amber)]" />
          <span>Wiring from {pendingWireSource.handleId.toUpperCase()} — tap target pin</span>
          <button
            type="button"
            onClick={clearPendingWire}
            className="ml-1 rounded p-0.5 text-[var(--ink-muted)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Docked bottom-center cluster: Verified Diff Banner + Clock & Zoom Pill */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
        {activeDiff && (
          <div className="pointer-events-auto flex items-center gap-3 whitespace-nowrap rounded-lg border border-[var(--diff-add)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs shadow-sm">
            <span className="font-mono font-semibold text-[var(--diff-add)]">
              Verified: {activeDiff.passedRows}/{activeDiff.totalRows} pass
            </span>
            <div className="h-3.5 w-px bg-[var(--border-subtle)]" />
            <button
              type="button"
              onClick={acceptDiff}
              className="flex items-center gap-1 rounded bg-[var(--diff-add)] px-2 py-0.5 font-medium text-white hover:opacity-90"
            >
              <Check className="h-3 w-3" /> Accept
            </button>
            <button
              type="button"
              onClick={rejectDiff}
              className="flex items-center gap-1 rounded border border-[var(--border-subtle)] px-2 py-0.5 font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)]"
            >
              <X className="h-3 w-3" /> Reject
            </button>
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/95 px-2 py-1 shadow-sm backdrop-blur-sm">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Cmd/Ctrl+Z)"
            className="hidden h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] disabled:opacity-35 sm:flex"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Cmd/Ctrl+Shift+Z)"
            className="hidden h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] disabled:opacity-35 sm:flex"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <div className="mx-0.5 hidden h-4 w-px bg-[var(--border-subtle)] sm:block" />

          <button
            type="button"
            onClick={stepBackClock}
            title="Step Back (Time-Travel)"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={stepClock}
            title="Step Clock"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleClockPlay}
            title={clockPlaying ? 'Pause Clock' : 'Run Clock'}
            className={`flex h-7 w-7 items-center justify-center rounded-full ${
              clockPlaying
                ? 'bg-[var(--signal-high-bg)] text-[var(--signal-high)]'
                : 'text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]'
            }`}
          >
            {clockPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={resetClock}
            title="Reset Cycle"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <span className="px-1.5 font-mono text-[11px] font-medium text-[var(--ink-secondary)]">
            T={clockCycle}
          </span>

          <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

          <button
            type="button"
            onClick={() => zoomOut({ duration: 150 })}
            title="Zoom Out"
            className="hidden h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] sm:flex"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomIn({ duration: 150 })}
            title="Zoom In"
            className="hidden h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] sm:flex"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fitView({ padding: 0.25, duration: 200 })}
            title="Fit View"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMinimapOpen(!minimapOpen)}
            title="Toggle Minimap"
            className={`hidden h-7 w-7 items-center justify-center rounded-full sm:flex ${
              minimapOpen
                ? 'bg-[var(--signal-high-bg)] text-[var(--signal-high)]'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)]'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleAutoLayout}
            title="Auto-Layout (ELKjs orthogonal)"
            className="flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)]"
          >
            <Workflow className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Layout</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function CircuitCanvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}
