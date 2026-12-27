'use client';

import { useEffect, useMemo, useState } from 'react';
import { Moon, Search, Sparkles, Sun, Cpu } from 'lucide-react';
import { CATALOG_LIST } from '@/lib/components-catalog';
import { useLogicStore } from '@/store/useLogicStore';

export function CommandPalette() {
  const open = useLogicStore((s) => s.commandPaletteOpen);
  const setOpen = useLogicStore((s) => s.setCommandPaletteOpen);
  const addComponentNode = useLogicStore((s) => s.addComponentNode);
  const setTheme = useLogicStore((s) => s.setTheme);
  const setActivePreset = useLogicStore((s) => s.setActivePreset);
  const setAgentMode = useLogicStore((s) => s.setAgentMode);

  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  const actions = useMemo(() => {
    const base = [
      {
        id: 'preset-adder',
        group: 'Presets',
        label: 'Load Preset: Broken 4-Bit Adder',
        icon: Cpu,
        run: () => setActivePreset('broken-adder'),
      },
      {
        id: 'preset-cpu',
        group: 'Presets',
        label: 'Load Preset: Live 8-Bit CPU',
        icon: Cpu,
        run: () => setActivePreset('live-cpu'),
      },
      {
        id: 'preset-sketch',
        group: 'Presets',
        label: 'Load Preset: Sample Whiteboard Sketch',
        icon: Cpu,
        run: () => setActivePreset('sample-sketch'),
      },
      {
        id: 'mode-co',
        group: 'AI Agent',
        label: 'Switch to Co-Engineer Mode',
        icon: Sparkles,
        run: () => setAgentMode('co-engineer'),
      },
      {
        id: 'mode-tutor',
        group: 'AI Agent',
        label: 'Switch to Socratic Tutor Mode',
        icon: Sparkles,
        run: () => setAgentMode('tutor'),
      },
      {
        id: 'theme-light',
        group: 'Theme',
        label: 'Theme: Precision Paper (Light)',
        icon: Sun,
        run: () => setTheme('light'),
      },
      {
        id: 'theme-dark',
        group: 'Theme',
        label: 'Theme: Matte Charcoal (Dark)',
        icon: Moon,
        run: () => setTheme('dark'),
      },
      ...CATALOG_LIST.map((c) => ({
        id: `add-${c.kind}`,
        group: 'Place Component',
        label: `Add ${c.name} (${c.shortName})`,
        icon: Cpu,
        run: () => addComponentNode(c.kind),
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return base.slice(0, 12);
    return base.filter(
      (a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
    );
  }, [query, addComponentNode, setTheme, setActivePreset, setAgentMode]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 px-4 pt-[12vh] backdrop-blur-[1px]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-3 py-2.5">
          <Search className="h-4 w-4 text-[var(--ink-muted)]" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a gate, preset, or command..."
            className="flex-1 bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <kbd className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => {
                  action.run();
                  setOpen(false);
                  setQuery('');
                }}
                className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  {action.label}
                </span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  {action.group}
                </span>
              </button>
            );
          })}
          {actions.length === 0 && (
            <p className="py-6 text-center text-xs text-[var(--ink-muted)]">No matching commands</p>
          )}
        </div>
      </div>
    </div>
  );
}
