'use client';

import { useEffect, useState } from 'react';
import { Layers, Sparkles, X } from 'lucide-react';
import { useLogicStore } from '@/store/useLogicStore';
import { TopCommandBar } from './TopCommandBar';
import { LeftComponentRail } from './LeftComponentRail';
import { RightAgentDock } from './RightAgentDock';
import { BottomWaveformDrawer } from './BottomWaveformDrawer';
import { CommandPalette } from './CommandPalette';
import { RippleLoader } from './RippleLoader';
import { CircuitCanvas } from '@/components/canvas/CircuitCanvas';

export function WorkbenchShell() {
  const theme = useLogicStore((s) => s.theme);
  const leftRailOpen = useLogicStore((s) => s.leftRailOpen);
  const rightDockOpen = useLogicStore((s) => s.rightDockOpen);
  const mobileSheet = useLogicStore((s) => s.mobileSheet);
  const setMobileSheet = useLogicStore((s) => s.setMobileSheet);
  const statusMessage = useLogicStore((s) => s.statusMessage);
  const setStatusMessage = useLogicStore((s) => s.setStatusMessage);
  const clockPlaying = useLogicStore((s) => s.clockPlaying);
  const stepClock = useLogicStore((s) => s.stepClock);
  const hydrateFromStorage = useLogicStore((s) => s.hydrateFromStorage);
  const undo = useLogicStore((s) => s.undo);
  const redo = useLogicStore((s) => s.redo);
  const copySelection = useLogicStore((s) => s.copySelection);
  const pasteClipboard = useLogicStore((s) => s.pasteClipboard);

  const [bootPhase, setBootPhase] = useState<'active' | 'fading' | 'done'>('active');

  // Hydrate guest localStorage + brief ~1.0s Precision Ripple boot with smooth fade-out
  useEffect(() => {
    hydrateFromStorage();
    const fadeTimer = setTimeout(() => setBootPhase('fading'), 850);
    const doneTimer = setTimeout(() => setBootPhase('done'), 1160);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [hydrateFromStorage]);

  // Global Undo / Redo / Copy / Paste shortcuts (Cmd on macOS, Ctrl on Win/Linux)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        redo();
      } else if (key === 'c') {
        copySelection();
      } else if (key === 'v') {
        pasteClipboard();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, copySelection, pasteClipboard]);

  // Auto-step clock when Play is active
  useEffect(() => {
    if (!clockPlaying) return;
    const id = setInterval(() => stepClock(), 700);
    return () => clearInterval(id);
  }, [clockPlaying, stepClock]);

  // Sync theme token attribute on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const apply = () => root.setAttribute('data-theme', mq.matches ? 'dark' : 'light');
      apply();
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
    root.setAttribute('data-theme', theme);
  }, [theme]);

  // Register lightweight offline service worker for PWA
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  // Auto-dismiss transient status toast
  useEffect(() => {
    if (!statusMessage) return;
    const t = setTimeout(() => setStatusMessage(null), 2600);
    return () => clearTimeout(t);
  }, [statusMessage, setStatusMessage]);

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Zone 1: Top Command Bar (44px fixed) */}
      <TopCommandBar />

      {/* Middle horizontal workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Zone 2: Left Component Rail (desktop 220px fixed) */}
        {leftRailOpen && (
          <aside className="hidden w-[220px] shrink-0 border-r border-[var(--border-subtle)] md:block">
            <LeftComponentRail />
          </aside>
        )}

        {/* Zone 3: Center Interactive Workbench (fluid) */}
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1">
            <CircuitCanvas />
          </div>

          {/* Zone 5: Bottom Clock Time-Travel Drawer (collapsible) */}
          <BottomWaveformDrawer />
        </main>

        {/* Zone 4: Right Agent & Inspector Dock (desktop 340px fixed) */}
        {rightDockOpen && (
          <aside className="hidden w-[340px] shrink-0 border-l border-[var(--border-subtle)] md:block">
            <RightAgentDock />
          </aside>
        )}

        {/* Transient compact status toast */}
        {statusMessage && (
          <div className="pointer-events-none fixed top-14 left-1/2 z-40 -translate-x-1/2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] shadow-sm">
            {statusMessage}
          </div>
        )}
      </div>

      {/* Mobile (<768px) quick sheet launcher bar — keeps ~85% canvas open */}
      <div className="flex h-11 shrink-0 items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] md:hidden">
        <button
          type="button"
          onClick={() => setMobileSheet(mobileSheet === 'components' ? 'none' : 'components')}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
            mobileSheet === 'components'
              ? 'bg-[var(--signal-high-bg)] text-[var(--signal-high)]'
              : 'text-[var(--ink-secondary)]'
          }`}
        >
          <Layers className="h-4 w-4" />
          Components
        </button>
        <div className="h-5 w-px bg-[var(--border-subtle)]" />
        <button
          type="button"
          onClick={() => setMobileSheet(mobileSheet === 'agent' ? 'none' : 'agent')}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
            mobileSheet === 'agent'
              ? 'bg-[var(--signal-high-bg)] text-[var(--signal-high)]'
              : 'text-[var(--ink-secondary)]'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          AI & Table
        </button>
      </div>

      {/* Mobile slide-up bottom sheets */}
      {mobileSheet !== 'none' && (
        <div
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/25 md:hidden"
          onClick={() => setMobileSheet('none')}
        >
          <div
            className="animate-sheet-up flex h-[62dvh] flex-col overflow-hidden rounded-t-xl border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2">
              <span className="font-mono text-[11px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
                {mobileSheet === 'components' ? 'Component Library' : 'AI Agent & Truth Table'}
              </span>
              <button
                type="button"
                onClick={() => setMobileSheet('none')}
                className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-panel-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {mobileSheet === 'components' ? <LeftComponentRail /> : <RightAgentDock />}
            </div>
          </div>
        </div>
      )}

      {/* Cmd/Ctrl + K Quick Command Palette */}
      <CommandPalette />

      {/* Theme-matched Precision Ripple Boot Screen (@loading-ui/ripple style) */}
      {bootPhase !== 'done' && (
        <RippleLoader
          message="Initializing 4-state engine..."
          fadingOut={bootPhase === 'fading'}
        />
      )}
    </div>
  );
}
