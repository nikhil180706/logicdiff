'use client';

import { useState } from 'react';
import { CheckCircle2, ScanLine, Sparkles, X } from 'lucide-react';
import { applyOrthogonalLayout } from '@/lib/auto-layout';
import type { VisionNetlist } from '@/lib/schemas';
import { simulateCircuit } from '@/lib/simulator';
import { useLogicStore } from '@/store/useLogicStore';
import type { LogicEdge, LogicNode } from '@/types/circuit';

interface SketchImportModalProps {
  open: boolean;
  onClose: () => void;
}

export function SketchImportModal({ open, onClose }: SketchImportModalProps) {
  const [scanning, setScanning] = useState(false);
  const [scanStage, setScanStage] = useState<string | null>(null);
  const [pendingLowConf, setPendingLowConf] = useState<{
    nodes: LogicNode[];
    edges: LogicEdge[];
    overallConfidence: number;
    warnings: string[];
  } | null>(null);

  if (!open) return null;

  const handleScan = async () => {
    setScanning(true);
    setScanStage('Uploading sketch to Vision pipeline...');
    try {
      await new Promise((r) => setTimeout(r, 320));
      setScanStage('Extracting strict JSON netlist...');
      const res = await fetch('/api/vision-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sample: 'sample-sketch.svg' }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error('Vision API failed');
      const data = (await res.json()) as VisionNetlist;

      setScanStage('Auto-routing with ELKjs orthogonal layout...');
      const rawNodes: LogicNode[] = data.components.map((c, idx) => ({
        id: c.id,
        type: 'gate',
        position: { x: 80 + idx * 90, y: 120 },
        data: {
          kind: c.kind,
          label: c.label,
          rotation: 0,
          value: c.kind === 'switch' || c.kind === 'clock' ? '0' : undefined,
          lowConfidence: c.confidence < 0.75,
          pinValues: {},
        },
      }));
      const rawEdges: LogicEdge[] = data.connections.map((conn) => ({
        id: conn.id,
        source: conn.source,
        sourceHandle: conn.sourceHandle,
        target: conn.target,
        targetHandle: conn.targetHandle,
        type: 'signal',
        data: { value: 'X', lowConfidence: conn.confidence < 0.75 },
      }));

      const laidOut = await applyOrthogonalLayout(rawNodes, rawEdges);
      const sim = simulateCircuit(laidOut, rawEdges, {}, false);

      setPendingLowConf({
        nodes: sim.nodes,
        edges: sim.edges,
        overallConfidence: data.overallConfidence,
        warnings: data.warnings,
      });
      setScanStage(null);
    } catch {
      setScanStage('Scan failed — please retry');
    } finally {
      setScanning(false);
    }
  };

  const handleConfirmAndSimulate = () => {
    if (!pendingLowConf) return;
    const confirmedNodes = pendingLowConf.nodes.map((n) => ({
      ...n,
      data: { ...n.data, lowConfidence: false },
    }));
    const confirmedEdges = pendingLowConf.edges.map((e) => ({
      ...e,
      data: { ...e.data, value: e.data?.value ?? 'X', lowConfidence: false },
    }));
    const sim = simulateCircuit(confirmedNodes, confirmedEdges, {}, false);
    useLogicStore.setState((s) => ({
      nodes: sim.nodes,
      edges: sim.edges,
      sequentialState: sim.sequentialState,
      activePreset: 'sample-sketch',
      focusNonce: s.focusNonce + 1,
      statusMessage: 'Sketch confirmed & simulated (ELKjs orthogonal layout)',
    }));
    setPendingLowConf(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center gap-2">
            <ScanLine className="h-4 w-4 text-[var(--signal-high)]" />
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Sample Whiteboard Sketch — Photo-to-Circuit
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-panel-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          {/* Preview frame with blueprint scan-line overlay */}
          <div className="relative overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <img
              src="/sample-sketch.svg"
              alt="Sample hand-drawn logic schematic"
              className="block h-auto w-full"
            />
            {scanning && (
              <div className="pointer-events-none absolute inset-0 bg-[var(--signal-high)]/5">
                <div className="logic-scan-line absolute right-0 left-0 h-0.5 bg-[var(--signal-high)] shadow-sm" />
              </div>
            )}
          </div>

          {scanStage && (
            <p className="mt-3 font-mono text-[11px] font-medium text-[var(--signal-high)]">
              {scanStage}
            </p>
          )}

          {pendingLowConf && (
            <div className="mt-3 rounded-lg border border-[var(--blast-amber)]/60 bg-[var(--blast-amber-bg)] p-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-semibold text-[var(--blast-amber)]">
                  CONFIDENCE: {Math.round(pendingLowConf.overallConfidence * 100)}% — REVIEW NEEDED
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--ink-primary)]">
                Detected <strong>XOR1</strong> and wire <strong>B → XOR1</strong> below 75% confidence (amber dashed marker in sketch). Confirm to lock and simulate on canvas.
              </p>
            </div>
          )}

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)]"
            >
              Cancel
            </button>
            {!pendingLowConf ? (
              <button
                type="button"
                disabled={scanning}
                onClick={handleScan}
                className="flex items-center gap-1.5 rounded-md bg-[var(--ink-primary)] px-3.5 py-1.5 text-xs font-medium text-[var(--bg-panel)] hover:opacity-90 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {scanning ? 'Scanning...' : 'Scan with Bedrock Vision'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConfirmAndSimulate}
                className="flex items-center gap-1.5 rounded-md bg-[var(--signal-high)] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Confirm & Simulate
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
