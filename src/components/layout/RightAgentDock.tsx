'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Hammer,
  ImagePlus,
  Send,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Trash2,
  Zap,
} from 'lucide-react';
import { PropertyInspector } from './PropertyInspector';
import { applyOrthogonalLayout } from '@/lib/auto-layout';
import { verifyPatch, type CircuitPatch } from '@/lib/diff-engine';
import type { ChatAction, ChatResponse, VisionNetlist } from '@/lib/schemas';
import { computeTruthTable, simulateCircuit } from '@/lib/simulator';
import { useLogicStore } from '@/store/useLogicStore';
import type { LogicEdge, LogicNode, PresetId } from '@/types/circuit';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: 'amazon-bedrock' | 'local-deterministic-fallback';
  toolSteps?: string[];
  actions?: ChatAction[];
  timestamp: number;
}

const STARTER_CHIPS: Record<PresetId, string[]> = {
  'broken-adder': [
    'Why is this 4-Bit Adder failing?',
    'Build a Half Adder on canvas',
    'What if FA1 Carry-Out is stuck at 0?',
    'Explain how this circuit works',
  ],
  'live-cpu': [
    'Explain how this 8-Bit CPU works',
    'What if ALU output is stuck at 0?',
    'Build a Half Adder on canvas',
    'Check for any floating X or contention E pins',
  ],
  'sample-sketch': [
    'Check for floating X pins in this sketch',
    'What if AND1 is stuck at 0?',
    'Build a Full Adder on canvas',
    'Explain how this circuit works',
  ],
};

/** Lightweight inline renderer for **bold**, `code` pills, and bullet lines (no heavy deps). */
function MessageBody({ text }: { text: string }) {
  const lines = text.split('\n');

  const renderInline = (line: string, keyPrefix: string) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith('**') && tok.endsWith('**')) {
        return (
          <strong key={`${keyPrefix}-${i}`} className="font-semibold text-[var(--ink-primary)]">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith('`') && tok.endsWith('`')) {
        return (
          <code
            key={`${keyPrefix}-${i}`}
            className="mx-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel-muted)] px-1 py-0.2 font-mono text-[10px] font-medium text-[var(--signal-high)]"
          >
            {tok.slice(1, -1)}
          </code>
        );
      }
      return <span key={`${keyPrefix}-${i}`}>{tok}</span>;
    });
  };

  return (
    <div className="space-y-1 text-xs leading-relaxed text-[var(--ink-primary)]">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith('- ')) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--ink-muted)]" />
              <span>{renderInline(trimmed.slice(2), `li-${idx}`)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(line, `p-${idx}`)}</p>;
      })}
    </div>
  );
}

function ToolStepsPill({ steps }: { steps: string[] }) {
  const [expanded, setExpanded] = useState(false);
  if (steps.length === 0) return null;

  return (
    <div className="mb-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[10px]">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-1 px-2 py-1 text-left font-mono text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
      >
        {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        <span>{steps.length} tool step{steps.length === 1 ? '' : 's'} executed</span>
      </button>
      {expanded && (
        <ul className="space-y-0.5 border-t border-[var(--border-subtle)] px-2.5 py-1.5 font-mono text-[9.5px] text-[var(--ink-secondary)]">
          {steps.map((s, i) => (
            <li key={i}>• {s}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function RightAgentDock() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const threadEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const rightDockTab = useLogicStore((s) => s.rightDockTab);
  const setRightDockTab = useLogicStore((s) => s.setRightDockTab);
  const agentMode = useLogicStore((s) => s.agentMode);
  const activePreset = useLogicStore((s) => s.activePreset);
  const nodes = useLogicStore((s) => s.nodes);
  const edges = useLogicStore((s) => s.edges);
  const simStatus = useLogicStore((s) => s.simStatus);
  const clockCycle = useLogicStore((s) => s.clockCycle);
  const sequentialState = useLogicStore((s) => s.sequentialState);
  const blastResult = useLogicStore((s) => s.blastResult);
  const lastInjectedBug = useLogicStore((s) => s.lastInjectedBug);

  const previewDiffPatch = useLogicStore((s) => s.previewDiffPatch);
  const acceptDiff = useLogicStore((s) => s.acceptDiff);
  const focusNodeIds = useLogicStore((s) => s.focusNodeIds);
  const runWhatIf = useLogicStore((s) => s.runWhatIf);
  const clearWhatIf = useLogicStore((s) => s.clearWhatIf);
  const buildTemplateCircuit = useLogicStore((s) => s.buildTemplateCircuit);
  const setStatusMessage = useLogicStore((s) => s.setStatusMessage);
  const pendingAgentPrompt = useLogicStore((s) => s.pendingAgentPrompt);
  const clearPendingAgentPrompt = useLogicStore((s) => s.clearPendingAgentPrompt);

  const selectedNodes = useMemo(() => nodes.filter((n) => n.selected), [nodes]);
  const selectedEdges = useMemo(() => edges.filter((e) => e.selected), [edges]);

  const truthTable = useMemo(
    () => (rightDockTab === 'truth-table' ? computeTruthTable(nodes, edges) : null),
    [rightDockTab, nodes, edges]
  );

  // Auto-scroll to latest message
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Announce injected bugs inside chat thread for smooth context
  const lastBugAnnounced = useRef<string | null>(null);
  useEffect(() => {
    if (lastInjectedBug && lastInjectedBug !== lastBugAnnounced.current) {
      lastBugAnnounced.current = lastInjectedBug;
      setMessages((prev) => [
        ...prev,
        {
          id: `sys-bug-${Date.now()}`,
          role: 'assistant',
          content: `**Bug injected:** ${lastInjectedBug}\nAsk me *"Why is this circuit failing?"* to trace it.`,
          toolSteps: ['Fault injector modified live netlist'],
          timestamp: Date.now(),
        },
      ]);
    }
  }, [lastInjectedBug]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          mode: agentMode,
          presetId: activePreset,
          history: nextHistory.slice(-10).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          selectedNodeIds: selectedNodes.map((n) => n.id),
          selectedEdgeIds: selectedEdges.map((e) => e.id),
          circuit: {
            nodes: nodes.map((n) => ({
              id: n.id,
              kind: n.data.kind,
              label: n.data.label,
              pinValues: n.data.pinValues,
              busValue: n.data.busValue,
              lowConfidence: n.data.lowConfidence,
            })),
            edges: edges.map((e) => ({
              id: e.id,
              source: e.source,
              sourceHandle: e.sourceHandle,
              target: e.target,
              targetHandle: e.targetHandle,
              value: e.data?.value,
              forcedFault: e.data?.forcedFault,
            })),
            hasFloating: simStatus.hasFloating,
            hasContention: simStatus.hasContention,
            hasCycle: simStatus.hasCycle,
            clockCycle,
          },
        }),
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) throw new Error('Chat route failed');
      const data = (await res.json()) as ChatResponse;

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          provider: data.provider,
          toolSteps: data.toolSteps,
          actions: data.actions,
          timestamp: Date.now(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content:
            'Request timed out — local simulator is still active. Please retry your question.',
          toolSteps: ['Timeout fallback triggered'],
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  // Auto-send queued prompts from Scope "Explain Waveform" button
  useEffect(() => {
    if (!pendingAgentPrompt || isLoading) return;
    const queued = pendingAgentPrompt;
    clearPendingAgentPrompt();
    void sendMessage(queued);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAgentPrompt]);

  const handleAttachImage = async (file: File) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `u-img-${Date.now()}`,
        role: 'user',
        content: `Attached whiteboard sketch: \`${file.name}\``,
        timestamp: Date.now(),
      },
    ]);
    setIsLoading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch('/api/vision-import', {
        method: 'POST',
        body: fd,
        signal: AbortSignal.timeout(10000),
      });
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
        data: { value: 'X', lowConfidence: conn.confidence < 0.75 },
      }));

      const laidOut = await applyOrthogonalLayout(rawNodes, rawEdges);
      const sim = simulateCircuit(laidOut, rawEdges, {}, false);
      useLogicStore.setState({
        nodes: sim.nodes,
        edges: sim.edges,
        sequentialState: sim.sequentialState,
        activePreset: 'sample-sketch',
      });

      const lowConfNodes = rawNodes.filter((n) => n.data.lowConfidence).map((n) => n.data.label);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-img-${Date.now()}`,
          role: 'assistant',
          content: `Imported **${data.components.length} components** (${Math.round(
            data.overallConfidence * 100
          )}% confidence) with ELKjs orthogonal layout.${
            lowConfNodes.length > 0
              ? `\nAmber review needed on: ${lowConfNodes.map((l) => `\`${l}\``).join(', ')}.`
              : ''
          }`,
          toolSteps: [
            `Uploaded ${file.name}`,
            `Extracted netlist (${data.source})`,
            'Auto-routed with ELKjs',
          ],
          actions:
            lowConfNodes.length > 0
              ? [
                  {
                    type: 'highlight',
                    label: 'Focus Low-Confidence Items',
                    nodeIds: rawNodes.filter((n) => n.data.lowConfidence).map((n) => n.id),
                  },
                ]
              : [],
          timestamp: Date.now(),
        },
      ]);
    } catch {
      setStatusMessage('Sketch import failed — please try again');
    } finally {
      setIsLoading(false);
    }
  };

  const toPatch = (action: Extract<ChatAction, { type: 'diff' }>): CircuitPatch => ({
    id: action.patchId,
    title: action.title,
    explanation: action.explanation,
    removeEdgeIds: action.removeEdgeIds,
    addEdges: action.addEdges.map((e) => ({
      ...e,
      type: 'signal',
      data: { value: '1', diffStatus: 'add' },
    })),
  });

  const starterChips = STARTER_CHIPS[activePreset] ?? STARTER_CHIPS['broken-adder'];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--bg-panel)]">
      {/* Top Dock Tabs */}
      <div className="flex h-9 shrink-0 border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setRightDockTab('agent')}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 text-xs font-medium transition-colors ${
            rightDockTab === 'agent'
              ? 'border-[var(--signal-high)] text-[var(--ink-primary)]'
              : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          AI Agent
        </button>
        <button
          type="button"
          onClick={() => setRightDockTab('inspect')}
          className={`flex flex-1 items-center justify-center gap-1 border-b-2 text-[11px] font-medium transition-colors ${
            rightDockTab === 'inspect'
              ? 'border-[var(--signal-high)] text-[var(--ink-primary)]'
              : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <SlidersHorizontal className="h-3 w-3" />
          Inspect
        </button>
        <button
          type="button"
          onClick={() => setRightDockTab('truth-table')}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 text-xs font-medium transition-colors ${
            rightDockTab === 'truth-table'
              ? 'border-[var(--signal-high)] text-[var(--ink-primary)]'
              : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <Table2 className="h-3.5 w-3.5" />
          Truth Table
          {blastResult && blastResult.flippedRows.length > 0 && (
            <span className="rounded bg-[var(--blast-amber-bg)] px-1 font-mono text-[9px] font-semibold text-[var(--blast-amber)]">
              Δ{blastResult.flippedRows.length}
            </span>
          )}
        </button>
      </div>

      {rightDockTab === 'agent' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Compact Sub-Header: Mode badge + Clear Chat */}
          <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded bg-[var(--signal-high-bg)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--signal-high)]">
                <Activity className="h-2.5 w-2.5" />
                {agentMode === 'co-engineer' ? 'CO-ENGINEER' : 'SOCRATIC TUTOR'}
              </span>
              {(simStatus.hasFloating || simStatus.hasContention) && (
                <span className="rounded bg-[var(--blast-amber-bg)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--blast-amber)]">
                  {simStatus.hasContention ? 'E SHORT' : 'X FLOAT'}
                </span>
              )}
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                title="Clear chat"
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[var(--ink-muted)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)]"
              >
                <Trash2 className="h-3 w-3" />
                Clear
              </button>
            )}
          </div>

          {/* Scrollable Chat Thread */}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {messages.length === 0 && (
              <div className="space-y-3 py-2">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  <p className="text-xs font-semibold text-[var(--ink-primary)]">
                    LogicDiff Hardware Agent
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                    {agentMode === 'co-engineer'
                      ? 'I read live 4-state simulator values and verify every proposed diff before applying. Ask in English or Hinglish.'
                      : 'Tutor mode is active — I spotlight diverging gates and guide you with hints without auto-fixing.'}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="px-0.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                    Try asking
                  </p>
                  {starterChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => sendMessage(chip)}
                      className="block w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-left text-xs text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel-muted)] hover:text-[var(--ink-primary)]"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[94%] rounded-lg px-2.5 py-2 ${
                    msg.role === 'user'
                      ? 'bg-[var(--ink-primary)] text-[var(--bg-panel)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="whitespace-pre-wrap text-xs leading-relaxed">
                      {msg.content}
                    </p>
                  ) : (
                    <>
                      {msg.toolSteps && <ToolStepsPill steps={msg.toolSteps} />}
                      <MessageBody text={msg.content} />

                      {/* Interactive Action Cards */}
                      {msg.actions && msg.actions.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          {msg.actions.map((action, idx) => {
                            if (action.type === 'diff') {
                              const patch = toPatch(action);
                              const check = verifyPatch(nodes, edges, patch, sequentialState);
                              return (
                                <div
                                  key={idx}
                                  className="rounded-md border border-[var(--diff-add)]/50 bg-[var(--diff-add-bg)] p-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="truncate font-mono text-[10px] font-semibold text-[var(--ink-primary)]">
                                      {action.title}
                                    </span>
                                    <span className="shrink-0 rounded bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--diff-add)]">
                                      Verified: {check.passedRows}/{check.totalRows} pass
                                    </span>
                                  </div>
                                  <div className="mt-1.5 flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => previewDiffPatch(patch)}
                                      className="rounded border border-[var(--diff-add)] bg-[var(--bg-panel)] px-2 py-1 text-[10px] font-medium text-[var(--diff-add)] hover:bg-[var(--bg-panel-muted)]"
                                    >
                                      Preview Visual Diff
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        previewDiffPatch(patch);
                                        acceptDiff();
                                      }}
                                      className="flex items-center gap-1 rounded bg-[var(--diff-add)] px-2 py-1 text-[10px] font-medium text-white hover:opacity-90"
                                    >
                                      <Check className="h-3 w-3" />
                                      Apply to Canvas
                                    </button>
                                  </div>
                                </div>
                              );
                            }

                            if (action.type === 'highlight') {
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => focusNodeIds(action.nodeIds)}
                                  className="flex w-full items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-panel-muted)]"
                                >
                                  <Crosshair className="h-3.5 w-3.5 text-[var(--blast-amber)]" />
                                  {action.label}
                                </button>
                              );
                            }

                            if (action.type === 'what_if') {
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() =>
                                    runWhatIf(action.targetType, action.targetId, action.forcedValue)
                                  }
                                  className="flex w-full items-center gap-1.5 rounded-md border border-[var(--blast-amber)]/60 bg-[var(--blast-amber-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--blast-amber)] hover:opacity-90"
                                >
                                  <Zap className="h-3.5 w-3.5" />
                                  Run What-If Blast Radius ({action.label})
                                </button>
                              );
                            }

                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => buildTemplateCircuit(action.template)}
                                className="flex w-full items-center gap-1.5 rounded-md border border-[var(--signal-high)]/50 bg-[var(--signal-high-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--signal-high)] hover:opacity-90"
                              >
                                <Hammer className="h-3.5 w-3.5" />
                                {action.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="max-w-[88%] space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 animate-pulse">
                <div className="font-mono text-[9.5px] text-[var(--ink-muted)]">
                  Reading netlist · Checking 4-state sim...
                </div>
                <div className="h-2.5 w-full rounded bg-[var(--border-subtle)]" />
                <div className="h-2.5 w-2/3 rounded bg-[var(--border-subtle)]" />
              </div>
            )}

            <div ref={threadEndRef} />
          </div>

          {/* Smart Chat Input Bar */}
          <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5">
            {selectedNodes.length > 0 && (
              <div className="mb-1.5 flex flex-wrap gap-1">
                {selectedNodes.slice(0, 3).map((n) => (
                  <span
                    key={n.id}
                    className="rounded border border-[var(--signal-high)]/40 bg-[var(--signal-high-bg)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--signal-high)]"
                  >
                    Selected: {n.data.label}
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-end gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel-muted)] p-1.5 focus-within:border-[var(--focus-ring)]">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) handleAttachImage(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Attach whiteboard sketch photo"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-panel)] hover:text-[var(--signal-high)]"
              >
                <ImagePlus className="h-4 w-4" />
              </button>

              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage(input);
                  }
                }}
                placeholder={
                  agentMode === 'co-engineer'
                    ? 'Ask in English or Hinglish...'
                    : 'Ask for a Socratic hint...'
                }
                className="max-h-24 min-h-[28px] flex-1 resize-none bg-transparent py-1 text-xs leading-snug text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              />

              <button
                type="button"
                disabled={!input.trim() || isLoading}
                onClick={() => sendMessage(input)}
                title="Send (Enter)"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--ink-primary)] text-[var(--bg-panel)] hover:opacity-90 disabled:opacity-35"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : rightDockTab === 'inspect' ? (
        <PropertyInspector selectedNode={selectedNodes[0]} />
      ) : (
        <div className="flex-1 space-y-3 overflow-y-auto p-3">
          {/* What-If Blast Radius Truth Table Diff */}
          {blastResult && (
            <div className="space-y-2 rounded-md border border-[var(--blast-amber)]/50 bg-[var(--blast-amber-bg)] p-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-semibold text-[var(--blast-amber)]">
                  BLAST RADIUS: {blastResult.targetLabel} = {blastResult.forcedValue}
                </span>
                <button
                  type="button"
                  onClick={clearWhatIf}
                  className="text-[10px] font-medium text-[var(--ink-secondary)] underline"
                >
                  Clear
                </button>
              </div>
              <p className="text-[11px] text-[var(--ink-primary)]">
                {blastResult.flippedRows.length} / {blastResult.totalRows} truth table rows flipped ·{' '}
                {blastResult.affectedNodeIds.length} nodes impacted
              </p>

              {blastResult.flippedRows.length > 0 && (
                <div className="max-h-40 overflow-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                  <table className="w-full border-collapse font-mono text-[10px]">
                    <thead className="bg-[var(--bg-panel-muted)]">
                      <tr>
                        <th className="border-b border-[var(--border-subtle)] px-1.5 py-1 text-left">
                          IN
                        </th>
                        <th className="border-b border-[var(--border-subtle)] px-1.5 py-1 text-left">
                          DIFF (BEFORE → AFTER)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {blastResult.flippedRows.slice(0, 16).map((row, idx) => (
                        <tr key={idx} className="border-b border-[var(--border-subtle)]/50">
                          <td className="px-1.5 py-1 text-[var(--ink-secondary)]">
                            {Object.entries(row.inputs)
                              .map(([k, v]) => `${k}:${v}`)
                              .join(' ')}
                          </td>
                          <td className="px-1.5 py-1 font-semibold text-[var(--blast-amber)]">
                            {row.changedOutputs
                              .map((out) => `${out} ${row.before[out]}→${row.after[out]}`)
                              .join(', ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              Live Truth Table ({truthTable?.rows.length ?? 0} rows)
            </span>
            <span className="font-mono text-[10px] text-[var(--ink-muted)]">4-state eval</span>
          </div>

          {truthTable && truthTable.rows.length > 0 ? (
            <div className="overflow-x-auto rounded-md border border-[var(--border-subtle)]">
              <table className="w-full border-collapse font-mono text-[11px]">
                <thead className="sticky top-0 bg-[var(--bg-panel-muted)]">
                  <tr>
                    {truthTable.inputLabels.map((lbl) => (
                      <th
                        key={`i-${lbl}`}
                        className="border-b border-[var(--border-subtle)] px-1.5 py-1 text-center text-[10px] font-semibold text-[var(--ink-secondary)]"
                      >
                        {lbl}
                      </th>
                    ))}
                    {truthTable.outputLabels.map((lbl) => (
                      <th
                        key={`o-${lbl}`}
                        className="border-b border-l border-[var(--border-subtle)] px-1.5 py-1 text-center text-[10px] font-semibold text-[var(--signal-high)]"
                      >
                        {lbl}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {truthTable.rows.map((row, idx) => (
                    <tr
                      key={idx}
                      className="border-b border-[var(--border-subtle)]/50 last:border-b-0 hover:bg-[var(--bg-panel-muted)]/60"
                    >
                      {truthTable.inputLabels.map((lbl) => (
                        <td
                          key={`iv-${lbl}`}
                          className="px-1.5 py-1 text-center text-[var(--ink-primary)]"
                        >
                          {row.inputs[lbl]}
                        </td>
                      ))}
                      {truthTable.outputLabels.map((lbl) => {
                        const v = row.outputs[lbl];
                        return (
                          <td
                            key={`ov-${lbl}`}
                            className="border-l border-[var(--border-subtle)] px-1.5 py-1 text-center font-semibold"
                            style={{
                              color:
                                v === '1'
                                  ? 'var(--signal-high)'
                                  : v === 'E'
                                    ? 'var(--signal-error)'
                                    : v === 'X'
                                      ? 'var(--blast-amber)'
                                      : 'var(--ink-secondary)',
                            }}
                          >
                            {v}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--ink-muted)]">
              Add Toggle Switches and LED Probes to generate a combinational truth table (up to 5 inputs = 32 rows).
            </p>
          )}
        </div>
      )}
    </div>
  );
}
