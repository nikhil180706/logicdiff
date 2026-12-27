'use client';

import { Cpu } from 'lucide-react';

interface RippleLoaderProps {
  message?: string;
  fadingOut?: boolean;
}

/**
 * Precision Paper / Matte Charcoal themed ripple loader (inspired by @loading-ui/ripple).
 * Uses lightweight CSS transform/opacity animations — zero WebGL, Chromebook-friendly.
 */
export function RippleLoader({
  message = 'Initializing 4-state engine...',
  fadingOut = false,
}: RippleLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-opacity duration-300 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Concentric ripple rings */}
      <div className="relative flex h-56 w-56 items-center justify-center">
        {[0, 1, 2, 3].map((idx) => (
          <span
            key={idx}
            aria-hidden="true"
            className="logic-ripple-ring pointer-events-none absolute rounded-full border border-[var(--signal-high)]/35 bg-[var(--signal-high)]/[0.03]"
            style={{
              width: `${68 + idx * 44}px`,
              height: `${68 + idx * 44}px`,
              animationDelay: `${idx * 0.22}s`,
            }}
          />
        ))}

        {/* Center instrument emblem */}
        <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-sm">
          <Cpu className="h-5 w-5 text-[var(--signal-high)]" />
        </div>
      </div>

      {/* Brand + monospace telemetry line */}
      <div className="mt-1 flex flex-col items-center gap-1.5">
        <span className="text-sm font-semibold tracking-tight text-[var(--ink-primary)]">
          LogicDiff
        </span>
        <span className="font-mono text-[11px] font-medium text-[var(--ink-secondary)]">
          {message}
        </span>
        {/* Thin progress trace bar */}
        <div className="mt-1 h-[2px] w-36 overflow-hidden rounded-full bg-[var(--border-subtle)]">
          <div className="logic-progress-bar h-full w-1/2 rounded-full bg-[var(--signal-high)]" />
        </div>
      </div>
    </div>
  );
}
