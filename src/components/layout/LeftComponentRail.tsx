'use client';

import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Camera, ChevronDown, ChevronRight, Search } from 'lucide-react';
import { applyOrthogonalLayout } from '@/lib/auto-layout';
import { CATALOG_LIST, CATEGORY_LABELS, CATEGORY_ORDER } from '@/lib/components-catalog';
import type { VisionNetlist } from '@/lib/schemas';
import { simulateCircuit } from '@/lib/simulator';
import { useLogicStore } from '@/store/useLogicStore';
import type { ComponentCategory, ComponentKind, LogicEdge, LogicNode } from '@/types/circuit';
import { GatePreviewIcon } from '@/components/canvas/GateSvg';

const DEFAULT_OPEN: Record<ComponentCategory, boolean> = {
  power: true,
  inputs: true,
  outputs: true,
  gates: true,
  plexers: false,
  arithmetic: true,
  sequential: false,
  custom: false,
};

export function LeftComponentRail() {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [openCategories, setOpenCategories] =
    useState<Record<ComponentCategory, boolean>>(DEFAULT_OPEN);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 250);
    return () => clearTimeout(t);
  }, [query]);

  const addComponentNode = useLogicStore((s) => s.addComponentNode);
  const customICs = useLogicStore((s) => s.customICs);
  const setStatusMessage = useLogicStore((s) => s.setStatusMessage);

  const isSearching = debouncedQuery.trim().length > 0;

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return CATALOG_LIST;
    return CATALOG_LIST.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [debouncedQuery]);

  const toggleCategory = (cat: ComponentCategory) => {
    setOpenCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const onDragStart = (event: DragEvent<HTMLButtonElement>, kind: ComponentKind) => {
    event.dataTransfer.setData('application/logicdiff-kind', kind);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <div className="flex h-full flex-col bg-[var(--bg-panel)]">
      {/* Photo-to-Circuit trigger (camera capture ready on Android/mobile) */}
      <div className="border-b border-[var(--border-subtle)] p-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = '';
            setStatusMessage(`Parsing "${file.name}" via Vision pipeline...`);
            try {
              const fd = new FormData();
              fd.append('image', file);
              const res = await fetch('/api/vision-import', { method: 'POST', body: fd });
              if (!res.ok) throw new Error('Vision API failed');
              const data = (await res.json()) as VisionNetlist;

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
                data: {
                  value: 'X',
                  lowConfidence: conn.confidence < 0.75,
                },
              }));

              const laidOut = await applyOrthogonalLayout(rawNodes, rawEdges);
              const sim = simulateCircuit(laidOut, rawEdges, {}, false);
              useLogicStore.setState({
                nodes: sim.nodes,
                edges: sim.edges,
                sequentialState: sim.sequentialState,
                activePreset: 'sample-sketch',
                mobileSheet: 'none',
                statusMessage: `Imported ${data.components.length} components (${Math.round(
                  data.overallConfidence * 100
                )}% conf, ${data.source})`,
              });
            } catch {
              setStatusMessage('Photo-to-Circuit import failed — please try again');
            }
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[var(--signal-high)]/40 bg-[var(--signal-high-bg)] px-2.5 py-2 text-xs font-medium text-[var(--signal-high)] transition-colors hover:border-[var(--signal-high)]"
        >
          <Camera className="h-3.5 w-3.5" />
          <span>Import Sketch Photo</span>
        </button>

        {/* Search input */}
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${CATALOG_LIST.length} parts...`}
            className="h-7 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel-muted)] pr-2 pl-7 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--focus-ring)] focus:outline-none"
          />
        </div>
      </div>

      {/* 8 Collapsible Accordion Categories (generous bottom padding prevents dev badge overlap) */}
      <div className="flex-1 space-y-1.5 overflow-y-auto p-2 pb-16">
        {CATEGORY_ORDER.map((category) => {
          const items = filtered.filter((c) => c.category === category);
          if (items.length === 0) return null;
          const isOpen = isSearching || openCategories[category];

          return (
            <section
              key={category}
              className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50"
            >
              <button
                type="button"
                onClick={() => toggleCategory(category)}
                className="flex w-full items-center justify-between px-2 py-1.5 text-left hover:bg-[var(--bg-panel-muted)]"
              >
                <span className="flex items-center gap-1 font-mono text-[9.5px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
                  {isOpen ? (
                    <ChevronDown className="h-3 w-3 text-[var(--ink-muted)]" />
                  ) : (
                    <ChevronRight className="h-3 w-3 text-[var(--ink-muted)]" />
                  )}
                  {CATEGORY_LABELS[category]}
                </span>
                <span className="rounded bg-[var(--bg-panel)] px-1 font-mono text-[9px] text-[var(--ink-muted)]">
                  {items.length}
                </span>
              </button>

              {isOpen && (
                <div className="grid grid-cols-2 gap-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] p-1.5">
                  {items.map((item) => (
                    <button
                      key={item.kind}
                      type="button"
                      draggable
                      onDragStart={(e) => onDragStart(e, item.kind)}
                      onClick={() => addComponentNode(item.kind)}
                      title={`${item.name} — ${item.description} (Click or drag)`}
                      className="group flex flex-col items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel-muted)] active:scale-[0.98]"
                    >
                      <GatePreviewIcon kind={item.kind} />
                      <span className="w-full truncate text-center font-mono text-[9.5px] font-medium text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]">
                        {item.shortName}
                      </span>
                    </button>
                  ))}
                  {category === 'custom' &&
                    customICs.map((cic) => (
                      <button
                        key={cic.id}
                        type="button"
                        onClick={() => {
                          const suffix = Date.now().toString(36).slice(-3);
                          const idMap = new Map<string, string>();
                          const clones = cic.nodes.map((n) => {
                            const nextId = `${n.id}-${suffix}`;
                            idMap.set(n.id, nextId);
                            return {
                              ...n,
                              id: nextId,
                              selected: false,
                              position: { x: n.position.x + 60, y: n.position.y + 60 },
                            };
                          });
                          const edgeClones = cic.edges
                            .map((e) => {
                              const s = idMap.get(e.source);
                              const t = idMap.get(e.target);
                              return s && t ? { ...e, id: `${e.id}-${suffix}`, source: s, target: t } : null;
                            })
                            .filter(Boolean) as LogicEdge[];
                          const sim = simulateCircuit(
                            [...useLogicStore.getState().nodes, ...clones],
                            [...useLogicStore.getState().edges, ...edgeClones],
                            useLogicStore.getState().sequentialState,
                            false
                          );
                          useLogicStore.setState({
                            nodes: sim.nodes,
                            edges: sim.edges,
                            sequentialState: sim.sequentialState,
                            statusMessage: `Placed Custom IC "${cic.name}"`,
                          });
                        }}
                        title={`Saved Custom IC (${cic.nodeCount} parts)`}
                        className="group flex flex-col items-center gap-1 rounded-md border border-[var(--signal-high)]/50 bg-[var(--signal-high-bg)] px-1.5 py-1.5"
                      >
                        <span className="font-mono text-[10px] font-bold text-[var(--signal-high)]">
                          {cic.shortName}
                        </span>
                        <span className="w-full truncate text-center font-mono text-[9px] text-[var(--ink-secondary)]">
                          {cic.name}
                        </span>
                      </button>
                    ))}
                </div>
              )}
            </section>
          );
        })}

        {filtered.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-[var(--border-subtle)] px-3 py-6 text-center">
            <p className="text-xs text-[var(--ink-muted)]">No matching components</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setDebouncedQuery('');
              }}
              className="rounded border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
            >
              Clear Search
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
