'use client';

import { useState } from 'react';
import { Check, Code2, Copy, Download, X } from 'lucide-react';

interface VerilogModalProps {
  open: boolean;
  code: string;
  filename: string;
  onClose: () => void;
}

export function VerilogModal({ open, code, filename, onClose }: VerilogModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[82dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-[var(--signal-high)]" />
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Synthesizable Verilog Export
            </h2>
            <span className="rounded bg-[var(--bg-panel-muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
              {filename}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-panel-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <pre className="min-h-0 flex-1 overflow-auto bg-[var(--bg-canvas)] p-4 font-mono text-[11.5px] leading-relaxed text-[var(--ink-primary)]">
          {code}
        </pre>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-4 py-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[var(--signal-high)]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Code'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 rounded-md bg-[var(--ink-primary)] px-3 py-1.5 text-xs font-medium text-[var(--bg-panel)] hover:opacity-90"
          >
            <Download className="h-3.5 w-3.5" />
            Download .v
          </button>
        </div>
      </div>
    </div>
  );
}
