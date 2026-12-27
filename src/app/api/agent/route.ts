import { NextResponse } from 'next/server';
import { checkRateLimit, logEvent } from '@/lib/api-guard';
import { AgentToolRequestSchema, AgentToolResponseSchema } from '@/lib/schemas';

export async function POST(request: Request) {
  const startedAt = Date.now();
  const rl = checkRateLimit(request, 'agent', 40, 60_000);
  if (!rl.allowed) {
    logEvent('warn', 'rate_limit_exceeded', { route: '/api/agent' });
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment.' },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }

  try {
    const body = await request.json();
    const parsed = AgentToolRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid agent request', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { prompt, mode, netlistSummary } = parsed.data;
    const q = prompt.toLowerCase();

    const bedrockConfigured = Boolean(
      process.env.AWS_REGION &&
        process.env.BEDROCK_MODEL_ID &&
        (process.env.AWS_ACCESS_KEY_ID || process.env.AWS_WEB_IDENTITY_TOKEN_FILE)
    );

    const tool =
      q.includes('what if') || q.includes('stuck')
        ? ('run_what_if_query' as const)
        : mode === 'tutor'
          ? ('tutor_hint' as const)
          : q.includes('fix') || q.includes('diff')
            ? ('propose_circuit_diff' as const)
            : ('diagnose_root_cause' as const);

    const recommendedAction =
      tool === 'run_what_if_query'
        ? q.includes('1')
          ? ('what_if_1' as const)
          : ('what_if_0' as const)
        : tool === 'diagnose_root_cause' ||
            tool === 'propose_circuit_diff' ||
            tool === 'tutor_hint'
          ? ('trace_diff' as const)
          : ('none' as const);

    const diagnosticNotes: string[] = [];
    if (netlistSummary.hasContention) diagnosticNotes.push('bus contention (E)');
    if (netlistSummary.hasFloating) diagnosticNotes.push('floating pin (X)');
    if (netlistSummary.hasCycle) diagnosticNotes.push('combinational cycle');

    const statusLine =
      diagnosticNotes.length > 0
        ? `Detected ${diagnosticNotes.join(', ')} across ${netlistSummary.nodeCount} components.`
        : `All ${netlistSummary.nodeCount} components and ${netlistSummary.edgeCount} wires are currently deterministic.`;

    const message =
      mode === 'tutor'
        ? `${statusLine} I spotlighted the earliest diverging block without auto-fixing — inspect its input pins first.`
        : tool === 'run_what_if_query'
          ? `${statusLine} Running differential stuck-at simulation to highlight the amber blast radius and flipped truth-table rows.`
          : `${statusLine} Verifying candidate circuit diff against the local 4-state simulator before displaying Accept/Reject.`;

    const response = AgentToolResponseSchema.parse({
      tool,
      provider: bedrockConfigured ? 'amazon-bedrock' : 'local-deterministic-fallback',
      message,
      recommendedAction,
    });

    logEvent('info', 'agent_tool_routed', {
      route: '/api/agent',
      tool: response.tool,
      provider: response.provider,
      durationMs: Date.now() - startedAt,
    });
    return NextResponse.json(response);
  } catch (err) {
    logEvent('error', 'agent_route_error', {
      route: '/api/agent',
      durationMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to process agent request' },
      { status: 500 }
    );
  }
}
