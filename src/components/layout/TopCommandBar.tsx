'use client';

import { useEffect, useState } from 'react';
import {
  Bug,
  ChevronDown,
  Code2,
  Cpu,
  Download,
  FileJson,
  FilePlus2,
  GraduationCap,
  ImageDown,
  Monitor,
  Moon,
  PanelLeft,
  PanelRight,
  Search,
  Share2,
  Sun,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { generateVerilog } from '@/lib/verilog-export';
import { useLogicStore } from '@/store/useLogicStore';
import type { PresetId, ThemePreference } from '@/types/circuit';
import { SketchImportModal } from './SketchImportModal';
import { VerilogModal } from './VerilogModal';

const PRESETS: { id: PresetId; label: string; short: string }[] = [
  { id: 'broken-adder', label: 'Broken 4-Bit Adder', short: '4-Bit Adder' },
  { id: 'live-cpu', label: 'Live 8-Bit CPU', short: '8-Bit CPU' },
  { id: 'sample-sketch', label: 'Sample Whiteboard', short: 'Sketch' },
];

export function TopCommandBar() {
  const theme = useLogicStore((s) => s.theme);
  const setTheme = useLogicStore((s) => s.setTheme);
  const agentMode = useLogicStore((s) => s.agentMode);
  const setAgentMode = useLogicStore((s) => s.setAgentMode);
  const activePreset = useLogicStore((s) => s.activePreset);
  const setActivePreset = useLogicStore((s) => s.setActivePreset);
  const leftRailOpen = useLogicStore((s) => s.leftRailOpen);
  const setLeftRailOpen = useLogicStore((s) => s.setLeftRailOpen);
  const rightDockOpen = useLogicStore((s) => s.rightDockOpen);
  const setRightDockOpen = useLogicStore((s) => s.setRightDockOpen);
  const setCommandPaletteOpen = useLogicStore((s) => s.setCommandPaletteOpen);
  const injectBug = useLogicStore((s) => s.injectBug);
  const clearCanvas = useLogicStore((s) => s.clearCanvas);
  const sketchModalOpen = useLogicStore((s) => s.sketchModalOpen);
  const setSketchModalOpen = useLogicStore((s) => s.setSketchModalOpen);
  const setStatusMessage = useLogicStore((s) => s.setStatusMessage);
  const [isOffline, setIsOffline] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [verilogOpen, setVerilogOpen] = useState(false);
  const [verilogCode, setVerilogCode] = useState('');

  useEffect(() => {
    const sync = () => setIsOffline(!navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  const handleExportJson = () => {
    const { nodes, edges, activePreset } = useLogicStore.getState();
    const blob = new Blob(
      [JSON.stringify({ app: 'LogicDiff', preset: activePreset, nodes, edges }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logicdiff-${activePreset}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
    setStatusMessage(`Exported logicdiff-${activePreset}.json`);
  };

  const handleExportVerilog = () => {
    const { nodes, edges, activePreset } = useLogicStore.getState();
    setVerilogCode(generateVerilog(nodes, edges, `logicdiff_${activePreset}`));
    setExportOpen(false);
    setVerilogOpen(true);
  };

  const handleExportSvg = () => {
    const { nodes, edges, activePreset } = useLogicStore.getState();
    const maxX = Math.max(640, ...nodes.map((n) => n.position.x + 180));
    const maxY = Math.max(420, ...nodes.map((n) => n.position.y + 120));
    const rects = nodes
      .map(
        (n) =>
          `<rect x="${n.position.x}" y="${n.position.y}" width="96" height="56" rx="6" fill="#FFFFFF" stroke="#18181B" stroke-width="1.6"/><text x="${
            n.position.x + 48
          }" y="${n.position.y + 32}" text-anchor="middle" font-family="monospace" font-size="11" fill="#18181B">${n.data.label}</text>`
      )
      .join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${maxX} ${maxY}" style="background:#F7F7F5">${rects}</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logicdiff-${activePreset}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
    setStatusMessage(`Exported schematic logicdiff-${activePreset}.svg (${edges.length} nets)`);
  };

  const cycleTheme = () => {
    const order: ThemePreference[] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  };

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  return (
    <header className="flex h-[44px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5">
      {/* Left: Panel toggle + Brand + Presets */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setLeftRailOpen(!leftRailOpen)}
          title="Toggle Component Rail"
          className="hidden h-7 w-7 items-center justify-center rounded text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)] md:flex"
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-1.5 pr-1">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-[var(--ink-primary)] text-[var(--bg-panel)]">
            <Cpu className="h-3.5 w-3.5" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-[var(--ink-primary)]">
            LogicDiff
          </span>
        </div>

        <div className="hidden h-4 w-px bg-[var(--border-subtle)] md:block" />

        {/* 3 Zero-Login Judge Presets */}
        <nav
          aria-label="Judge presets"
          className="hidden items-center gap-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel-muted)] p-0.5 md:flex"
        >
          {PRESETS.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setActivePreset(preset.id)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[var(--bg-panel)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {preset.short}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Center: Co-Engineer | Tutor segmented control */}
      <div className="flex items-center gap-1.5">
        <div
          role="group"
          aria-label="Agent mode"
          className="flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel-muted)] p-0.5"
        >
          <button
            type="button"
            onClick={() => setAgentMode('co-engineer')}
            className={`flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
              agentMode === 'co-engineer'
                ? 'bg-[var(--bg-panel)] text-[var(--signal-high)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Wrench className="h-3 w-3" />
            <span className="hidden sm:inline">Co-Engineer</span>
          </button>
          <button
            type="button"
            onClick={() => setAgentMode('tutor')}
            className={`flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
              agentMode === 'tutor'
                ? 'bg-[var(--bg-panel)] text-[var(--blast-amber)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <GraduationCap className="h-3 w-3" />
            <span className="hidden sm:inline">Tutor</span>
          </button>
        </div>

        <button
          type="button"
          onClick={injectBug}
          title="Inject a realistic single fault"
          className="hidden h-7 items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--blast-amber)] hover:bg-[var(--blast-amber-bg)] hover:text-[var(--blast-amber)] sm:flex"
        >
          <Bug className="h-3.5 w-3.5" />
          <span>Inject Bug</span>
        </button>
      </div>

      {/* Right: Offline pill, New, Export, Cmd+K, Theme, Share/Sign In, Right Dock toggle */}
      <div className="flex items-center gap-1">
        {isOffline && (
          <span className="hidden items-center gap-1 rounded-md border border-[var(--blast-amber)]/50 bg-[var(--blast-amber-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--blast-amber)] xl:inline-flex">
            <WifiOff className="h-3 w-3" /> Offline · Local Sim
          </span>
        )}

        <button
          type="button"
          onClick={clearCanvas}
          title="New Blank Circuit"
          className="hidden h-7 w-7 items-center justify-center rounded text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)] sm:flex"
        >
          <FilePlus2 className="h-4 w-4" />
        </button>

        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setExportOpen((o) => !o)}
            title="Export Verilog, SVG, or JSON"
            className="flex h-7 items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Export</span>
            <ChevronDown className="h-3 w-3" />
          </button>

          {exportOpen && (
            <div className="absolute right-0 top-9 z-50 w-48 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 shadow-lg">
              <button
                type="button"
                onClick={handleExportVerilog}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
              >
                <Code2 className="h-3.5 w-3.5 text-[var(--signal-high)]" />
                Export Verilog (.v)
              </button>
              <button
                type="button"
                onClick={handleExportSvg}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
              >
                <ImageDown className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                Export Image (.svg)
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
              >
                <FileJson className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                Export Netlist (.json)
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title="Command Palette (Cmd/Ctrl + K)"
          className="hidden h-7 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel-muted)] px-2 text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] md:flex"
        >
          <Search className="h-3 w-3" />
          <kbd className="font-mono text-[10px]">⌘K</kbd>
        </button>

        <button
          type="button"
          onClick={cycleTheme}
          title={`Theme: ${theme} (click to cycle)`}
          className="flex h-7 w-7 items-center justify-center rounded text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)]"
        >
          <ThemeIcon className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={async () => {
            const { nodes, edges, activePreset } = useLogicStore.getState();
            try {
              const res = await fetch('/api/projects', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-idempotency-key': `${activePreset}-${Date.now()}`,
                },
                body: JSON.stringify({
                  title: `LogicDiff — ${activePreset}`,
                  presetId: activePreset,
                  netlistJson: JSON.stringify({ nodes, edges }),
                }),
                signal: AbortSignal.timeout(5000),
              });
              const data = (await res.json()) as { shareId?: string; message?: string };
              setStatusMessage(
                data.shareId
                  ? `Snapshot ready (${data.shareId}) — guest mode`
                  : data.message ?? 'Snapshot saved'
              );
            } catch {
              setStatusMessage('Share timed out — local canvas remains intact');
            }
          }}
          className="hidden h-7 items-center gap-1 rounded-md bg-[var(--ink-primary)] px-2.5 text-[11px] font-medium text-[var(--bg-panel)] hover:opacity-90 sm:flex"
        >
          <Share2 className="h-3 w-3" />
          <span>Share</span>
        </button>

        <button
          type="button"
          onClick={() => setRightDockOpen(!rightDockOpen)}
          title="Toggle Agent & Inspector Dock"
          className="hidden h-7 w-7 items-center justify-center rounded text-[var(--ink-secondary)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)] md:flex"
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>

      <SketchImportModal open={sketchModalOpen} onClose={() => setSketchModalOpen(false)} />
      <VerilogModal
        open={verilogOpen}
        code={verilogCode}
        filename={`logicdiff_${activePreset}.v`}
        onClose={() => setVerilogOpen(false)}
      />
    </header>
  );
}
