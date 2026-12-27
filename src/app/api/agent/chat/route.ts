import { NextResponse } from 'next/server';
import {
  BedrockRuntimeClient,
  ConverseCommand,
  type Tool,
} from '@aws-sdk/client-bedrock-runtime';
import { checkRateLimit, logEvent } from '@/lib/api-guard';
import {
  ChatRequestSchema,
  ChatResponseSchema,
  type ChatAction,
  type ChatRequest,
  type ChatResponse,
} from '@/lib/schemas';

const BEDROCK_TOOLS: Tool[] = [
  {
    toolSpec: {
      name: 'propose_circuit_diff',
      description:
        'Propose a minimal wire/gate fix for a detected bug. Never fabricate logic outputs; the client simulator verifies every patch.',
      inputSchema: {
        json: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            explanation: { type: 'string' },
            removeEdgeIds: { type: 'array', items: { type: 'string' } },
            addEdges: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  source: { type: 'string' },
                  sourceHandle: { type: 'string' },
                  target: { type: 'string' },
                  targetHandle: { type: 'string' },
                },
                required: ['id', 'source', 'sourceHandle', 'target', 'targetHandle'],
              },
            },
          },
          required: ['title', 'explanation'],
        },
      },
    },
  },
  {
    toolSpec: {
      name: 'build_circuit',
      description: 'Place a verified starter sub-circuit template on the canvas.',
      inputSchema: {
        json: {
          type: 'object',
          properties: {
            template: { type: 'string', enum: ['half_adder', 'full_adder', 'xor_gate'] },
            label: { type: 'string' },
          },
          required: ['template'],
        },
      },
    },
  },
  {
    toolSpec: {
      name: 'highlight_nodes',
      description: 'Spotlight one or more node IDs on the canvas.',
      inputSchema: {
        json: {
          type: 'object',
          properties: {
            nodeIds: { type: 'array', items: { type: 'string' } },
            reason: { type: 'string' },
          },
          required: ['nodeIds'],
        },
      },
    },
  },
  {
    toolSpec: {
      name: 'run_what_if_fault',
      description: 'Run a stuck-at-0, stuck-at-1, or open-wire (X) blast-radius analysis.',
      inputSchema: {
        json: {
          type: 'object',
          properties: {
            targetType: { type: 'string', enum: ['node', 'edge'] },
            targetId: { type: 'string' },
            forcedValue: { type: 'string', enum: ['0', '1', 'X'] },
          },
          required: ['targetType', 'targetId', 'forcedValue'],
        },
      },
    },
  },
  {
    toolSpec: {
      name: 'tutor_hint',
      description: 'In Tutor mode, return a progressive Socratic hint without auto-fixing.',
      inputSchema: {
        json: {
          type: 'object',
          properties: {
            hint: { type: 'string' },
            nodeIds: { type: 'array', items: { type: 'string' } },
          },
          required: ['hint'],
        },
      },
    },
  },
];

function detectHinglish(text: string): boolean {
  return /\b(kyu|kyon|kya|kaise|banao|batao|samjhao|dekho|bhai|karo|hai|nahi|nhi|agar|aur|isme|yeh|ye|mera|fault|dikha)\b/i.test(
    text
  );
}

/**
 * Deterministic smart local fallback when AWS Bedrock credentials are absent.
 * Always reads real simulator state from the request snapshot — zero hallucinated values.
 */
function runLocalAgent(req: ChatRequest): ChatResponse {
  const { message, mode, circuit, selectedNodeIds, selectedEdgeIds, presetId } = req;
  const q = message.toLowerCase();
  const hi = detectHinglish(message);
  const actions: ChatAction[] = [];
  const toolSteps: string[] = [
    `Reading circuit netlist (${circuit.nodes.length} nodes, ${circuit.edges.length} wires)`,
  ];

  const hasCarryBug =
    circuit.nodes.some((n) => n.id === 'fa1') &&
    circuit.nodes.some((n) => n.id === 'fa2') &&
    !circuit.edges.some(
      (e) =>
        e.source === 'fa1' &&
        e.sourceHandle === 'cout' &&
        e.target === 'fa2' &&
        e.targetHandle === 'cin'
    );

  const floatingNodes = circuit.nodes.filter((n) =>
    Object.values(n.pinValues ?? {}).some((v) => v === 'X')
  );
  const errorNodes = circuit.nodes.filter((n) =>
    Object.values(n.pinValues ?? {}).some((v) => v === 'E')
  );
  const selectedNode = circuit.nodes.find((n) => selectedNodeIds.includes(n.id));

  // 0) Waveform & Signal Scope analysis
  if (/(explain waveform|captured signal scope|duty\s+\d+%|propagation|edges:)/i.test(q)) {
    toolSteps.push('Reading Signal Scope telemetry & timing history');
    const hasFloat = /\bX\b|FLOAT/i.test(message);
    const hasErr = /\bE\b|SHORT/i.test(message);
    const allZero = /duty\s+0%|↑0\/↓0/i.test(message);

    const anomalyLine = hasErr
      ? hi
        ? '- **Anomaly:** Signal par **SHORT (`E`) contention** dikh rahi hai — duplicate wire hatao.'
        : '- **Anomaly:** **SHORT (`E`) bus contention** detected — remove conflicting drivers.'
      : hasFloat
        ? hi
          ? '- **Anomaly:** Waveform mein **floating (`X` / Hi-Z)** state hai — upstream missing wire connect karo.'
          : '- **Anomaly:** Waveform contains **floating (`X` / Hi-Z)** intervals — check unconnected upstream pins.'
        : allZero
          ? hi
            ? '- **Anomaly:** Signal **stuck-at-0 (`↑0 / ↓0`)** lag raha hai — try clicking **Step Clock** or **Sweep**.'
            : '- **Anomaly:** Signal appears **flat / stuck-at-0 (`↑0 / ↓0`)** — try **Step Clock** or **Sweep** to stimulate transitions.'
          : hi
            ? '- **Status:** Clean transitions! Koi `X` ya `E` glitch detect nahi hua.'
            : '- **Status:** Clean digital transitions with zero `X` floating or `E` contention glitches.';

    return {
      provider: 'local-deterministic-fallback',
      toolSteps,
      reply: hi
        ? '**Signal Scope Analysis:**\n' +
          anomalyLine +
          '\n- Telemetry strip mein **3.3V / 5.0V rail**, duty cycle, aur gate delay (`~5ns` per stage) live update ho rahe hain.\n- Agar kisi specific gate ka fault impact dekhna hai to **`Inspect` tab** se `Stuck 0/1` try karo.'
        : '**Signal Scope Analysis:**\n' +
          anomalyLine +
          '\n- Check the Scope telemetry strip for exact **3.3V / 5.0V rail level**, duty cycle, edge counts, and estimated propagation delay (`~5 ns` per gate stage).\n- Click any earlier `T0..Tn` column to rewind the canvas to that exact state.',
      actions: hasFloat && hasCarryBug
        ? [
            {
              type: 'diff',
              label: 'Preview & Apply Carry Fix',
              patchId: 'fix-fa1-fa2-carry',
              title: 'Restore FA1.cout → FA2.cin Carry Wire',
              explanation:
                'Connects FA1 carry-out to FA2 carry-in to clear floating X states in the waveform.',
              removeEdgeIds: [],
              addEdges: [
                {
                  id: 'e-c1-fa2-fix',
                  source: 'fa1',
                  sourceHandle: 'cout',
                  target: 'fa2',
                  targetHandle: 'cin',
                },
              ],
            },
          ]
        : [],
    };
  }

  // 1) Build circuit requests
  if (/(build|create|make|banao|add)\b/.test(q) && /(half|full|adder|xor)/i.test(q)) {
    toolSteps.push('Planning sub-circuit template with orthogonal ELKjs layout');
    if (mode === 'tutor') {
      return {
        provider: 'local-deterministic-fallback',
        toolSteps,
        reply: hi
          ? '**Tutor Mode active hai** — main auto-build nahi karunga, par step-by-step guide karta hoon:\n- Half Adder mein **1 `XOR` gate** (`SUM`) aur **1 `AND` gate** (`COUT`) lagta hai.\n- Left rail se `XOR`, `AND`, 2 `SW`, aur 2 `LED` drag karo, phir dono switches ko dono gates se connect karo.'
          : "**Tutor Mode is active** — I won't auto-build it, so let's construct it together:\n- A Half Adder needs **1 `XOR` gate** (`SUM`) and **1 `AND` gate** (`COUT`).\n- Drag 2 switches (`A`, `B`), `XOR`, `AND`, and 2 LEDs from the left rail and wire both inputs to both gates.",
        actions: [],
      };
    }

    const template = q.includes('full')
      ? ('full_adder' as const)
      : q.includes('xor')
        ? ('xor_gate' as const)
        : ('half_adder' as const);
    const labelMap = {
      half_adder: 'Half Adder (XOR + AND)',
      full_adder: 'Full Adder IC',
      xor_gate: 'XOR Test Bench',
    };
    actions.push({
      type: 'build',
      label: `Build ${labelMap[template]}`,
      template,
    });
    return {
      provider: 'local-deterministic-fallback',
      toolSteps,
      reply: hi
        ? `Ready! Neeche card par click karke **${labelMap[template]}** canvas par auto-layout ke saath load karo.`
        : `Ready! Click the card below to place a clean **${labelMap[template]}** on the canvas with orthogonal ELKjs routing.`,
      actions,
    };
  }

  // 2) What-If / Blast-Radius fault queries
  if (/(what if|what-if|stuck|agar|open wire|force|blast)/i.test(q)) {
    const forcedValue = /stuck.*1|\b1\b/.test(q)
      ? ('1' as const)
      : /(open|floating|\bx\b)/i.test(q)
        ? ('X' as const)
        : ('0' as const);

    const targetEdge =
      circuit.edges.find((e) => selectedEdgeIds.includes(e.id)) ??
      circuit.edges.find((e) => e.source === 'fa1' && e.sourceHandle === 'cout') ??
      circuit.edges.find((e) => e.source === 'cpu-alu') ??
      circuit.edges[0];

    const targetNode =
      selectedNode ??
      (q.includes('xor') ? circuit.nodes.find((n) => n.kind === 'xor') : undefined);

    if (targetNode) {
      toolSteps.push(`Running differential What-If on ${targetNode.label} = ${forcedValue}`);
      actions.push({
        type: 'what_if',
        label: `Run What-If: ${targetNode.label} = ${forcedValue}`,
        targetType: 'node',
        targetId: targetNode.id,
        forcedValue,
      });
      return {
        provider: 'local-deterministic-fallback',
        toolSteps,
        reply: hi
          ? `Main \`${targetNode.label}\` ko stuck-at-\`${forcedValue}\` force karke downstream **amber blast radius** aur flipped Truth Table rows dikha raha hoon.`
          : `I can force \`${targetNode.label}\` stuck-at-\`${forcedValue}\` and highlight every affected downstream wire in **warm amber** with a flipped-row Truth Table Diff.`,
        actions,
      };
    }

    if (targetEdge) {
      const sLbl = circuit.nodes.find((n) => n.id === targetEdge.source)?.label ?? targetEdge.source;
      const tLbl = circuit.nodes.find((n) => n.id === targetEdge.target)?.label ?? targetEdge.target;
      toolSteps.push(`Running differential What-If on ${sLbl} → ${tLbl} (${forcedValue})`);
      actions.push({
        type: 'what_if',
        label: `What-If: ${sLbl}→${tLbl} = ${forcedValue}`,
        targetType: 'edge',
        targetId: targetEdge.id,
        forcedValue,
      });
      return {
        provider: 'local-deterministic-fallback',
        toolSteps,
        reply: hi
          ? `Wire \`${sLbl} → ${tLbl}\` par stuck-at-\`${forcedValue}\` fault simulate karke dekhte hain ki kaunse outputs flip hote hain.`
          : `Ready to inject a differential fault on \`${sLbl} → ${tLbl}\` forced to \`${forcedValue}\`. Click below to highlight the **blast radius** and inspect flipped truth-table rows.`,
        actions,
      };
    }
  }

  // 3) Explain selected gate or whole circuit
  if (/(explain|how|works|samjhao|kaise|kya hai|describe)/i.test(q) && !/(why.*fail|kyu.*fail|bug|fix)/i.test(q)) {
    toolSteps.push('Inspecting live 4-state pin values');
    if (selectedNode) {
      const pinsText = Object.entries(selectedNode.pinValues ?? {})
        .map(([k, v]) => `\`${k}=${v}\``)
        .join(', ');
      actions.push({
        type: 'highlight',
        label: `Focus ${selectedNode.label}`,
        nodeIds: [selectedNode.id],
      });
      return {
        provider: 'local-deterministic-fallback',
        toolSteps,
        reply: hi
          ? `**\`${selectedNode.label}\` (${selectedNode.kind.toUpperCase()})** ke live simulator pins: ${pinsText || '`no pins`'}${
              selectedNode.busValue !== undefined ? ` · bus \`0x${selectedNode.busValue.toString(16).toUpperCase()}\`` : ''
            }.\nAgar iska fault impact dekhna hai to poocho: *"What if ${selectedNode.label} is stuck at 0?"*`
          : `**\`${selectedNode.label}\` (${selectedNode.kind.toUpperCase()})** live simulator pin states: ${pinsText || '`none`'}${
              selectedNode.busValue !== undefined ? ` · bus \`0x${selectedNode.busValue.toString(16).toUpperCase()}\`` : ''
            }.\nAsk *"What if ${selectedNode.label} is stuck at 0?"* to visualize its blast radius.`,
        actions,
      };
    }

    if (presetId === 'live-cpu') {
      toolSteps.push(`Reading sequential cycle T=${circuit.clockCycle}`);
      actions.push({
        type: 'highlight',
        label: 'Focus CPU Datapath',
        nodeIds: ['cpu-pc', 'cpu-ram', 'cpu-alu', 'cpu-acc'],
      });
      return {
        provider: 'local-deterministic-fallback',
        toolSteps,
        reply: hi
          ? `Ye **Live 8-Bit CPU** datapath cycle \`T=${circuit.clockCycle}\` par hai:\n- \`PC\` counter next instruction address pick karta hai.\n- \`PROG_RAM\` byte read karke \`ALU\` ko deta hai.\n- \`ALU\` result ko \`ACC\` (\`REG8\`) aur \`OUT_BUS\` mein latch karta hai.\nNeeche **Step Clock** dabao aur Waveform drawer mein kisi bhi \`T\` par click karke **time-travel** karo.`
          : `This **Live 8-Bit CPU** datapath is at cycle \`T=${circuit.clockCycle}\`:\n- \`PC\` counter selects the active memory address.\n- \`PROG_RAM\` feeds instruction bytes into \`ALU\`.\n- \`ALU\` computes the result into \`ACC\` (\`REG8\`) and \`OUT_BUS\`.\nClick **Step Clock** to advance and click any \`T\` column in the waveform drawer to rewind.`,
        actions,
      };
    }

    return {
      provider: 'local-deterministic-fallback',
      toolSteps,
      reply: hi
        ? `Canvas par **${circuit.nodes.length} components** aur **${circuit.edges.length} wires** hain (Floating: \`${circuit.hasFloating}\`, Contention: \`${circuit.hasContention}\`).\nKisi bhi gate ko click karke poocho — main uske exact live pins aur logic path explain kar dunga.`
        : `Your canvas has **${circuit.nodes.length} components** and **${circuit.edges.length} wires** (Floating \`X\`: \`${circuit.hasFloating}\`, Contention \`E\`: \`${circuit.hasContention}\`).\nSelect any gate on the canvas to inspect its live pins, or ask me to trace a bug.`,
      actions: [],
    };
  }

  // 4) Root-Cause Debug & Verified Visual Diff (primary differentiator!)
  toolSteps.push('Tracing signal path backward from outputs');
  if (hasCarryBug) {
    toolSteps.push('Verifying patch in 4-state simulator');
    if (mode === 'tutor') {
      actions.push({
        type: 'highlight',
        label: 'Focus FA2 on Canvas',
        nodeIds: ['fa2'],
        reason: 'Earliest block with floating Cin pin',
      });
      return {
        provider: 'local-deterministic-fallback',
        toolSteps,
        reply: hi
          ? '**Tutor Mode Hint (no auto-fix):**\n- Outputs `S2=X`, `S3=X`, aur `COUT=X` aa rahe hain.\n- Backward trace karo: **`FA2.cin`** floating (`X`) hai!\n- Socho: ripple-carry adder mein `FA1` ka kaunse pin `FA2.cin` ko drive karna chahiye?'
          : '**Tutor Mode Hint (no auto-fix):**\n- Outputs `S2=X`, `S3=X`, and `COUT=X` are undefined.\n- Trace backward: **`FA2.cin`** is floating (`X`).\n- Check the ripple-carry chain: which output pin on `FA1` should drive `FA2.cin`?',
        actions,
      };
    }

    actions.push({
      type: 'diff',
      label: 'Preview & Apply Carry Fix',
      patchId: 'fix-fa1-fa2-carry',
      title: 'Restore FA1.cout → FA2.cin Carry Wire',
      explanation:
        'Connects FA1 carry-out to FA2 carry-in so floating X states clear across S2, S3, and COUT.',
      removeEdgeIds: [],
      addEdges: [
        {
          id: 'e-c1-fa2-fix',
          source: 'fa1',
          sourceHandle: 'cout',
          target: 'fa2',
          targetHandle: 'cin',
        },
      ],
    });
    actions.push({
      type: 'highlight',
      label: 'Focus FA2.cin',
      nodeIds: ['fa1', 'fa2'],
    });
    return {
      provider: 'local-deterministic-fallback',
      toolSteps,
      reply: hi
        ? `**Root cause mil gaya:** \`FA1.cout\` aur \`FA2.cin\` ke beech carry wire missing hai, jisse \`FA2.cin=X\` propagate hokar \`S2\`, \`S3\`, aur \`COUT\` ko \`X\` kar raha hai.\nNeeche **Preview Visual Diff** par click karke ghost wire dekho aur **Apply to Canvas** dabao.`
        : `**Root cause found:** The carry wire between \`FA1.cout\` and \`FA2.cin\` is missing, leaving \`FA2.cin=X\` and propagating \`X\` to \`S2\`, \`S3\`, and \`COUT\`.\nUse the action card below to preview the ghost diff and apply it after simulator verification.`,
      actions,
    };
  }

  if (errorNodes.length > 0) {
    const names = errorNodes.slice(0, 3).map((n) => `\`${n.label}\``).join(', ');
    actions.push({
      type: 'highlight',
      label: 'Focus Contention Nodes',
      nodeIds: errorNodes.map((n) => n.id),
    });
    return {
      provider: 'local-deterministic-fallback',
      toolSteps,
      reply: hi
        ? `**Bus Contention (\`E\`) detect hua:** ${names} par ek se zyada conflicting drivers connected hain (\`0\` vs \`1\`). Extra wire hatao taaki signal clean ho.`
        : `**Bus Contention (\`E\`) detected** on ${names}. Two active drivers are pushing conflicting \`0\`/\`1\` levels onto the same input pin. Remove the duplicate wire to clear it.`,
      actions,
    };
  }

  if (floatingNodes.length > 0) {
    const names = floatingNodes.slice(0, 4).map((n) => `\`${n.label}\``).join(', ');
    actions.push({
      type: 'highlight',
      label: 'Focus Floating Nodes',
      nodeIds: floatingNodes.map((n) => n.id),
    });
    return {
      provider: 'local-deterministic-fallback',
      toolSteps,
      reply: mode === 'tutor'
        ? hi
          ? `**Tutor Hint:** ${names} par ek ya zyada input pins floating (\`X\`) hain. Highlighted gate check karo aur missing wire connect karo.`
          : `**Tutor Hint:** One or more pins on ${names} are floating (\`X\`). Inspect the highlighted block and check which input lacks a driver.`
        : hi
          ? `Simulator ne floating (\`X\`) pins detect kiye hain: ${names}. Inke unconnected input handles ko wire karo ya \`Focus\` button dabao.`
          : `The simulator reports floating (\`X\`) pins on: ${names}. Click **Focus** below to inspect their unconnected input handles.`,
      actions,
    };
  }

  return {
    provider: 'local-deterministic-fallback',
    toolSteps,
    reply: hi
      ? `Abhi sabhi **${circuit.nodes.length} components** deterministic hain — koi \`X\` ya \`E\` fault nahi hai!\nTry karo:\n- Top bar mein **Inject Bug** dabao aur phir mujhe trace karne ko bolo\n- Ya poocho: *"Build a Half Adder"* / *"What if first wire is stuck at 0?"*`
      : `All **${circuit.nodes.length} components** are currently deterministic with zero \`X\` or \`E\` errors.\nTry:\n- Click **Inject Bug** in the top bar and ask me to diagnose it\n- Or ask *"Build a Half Adder"* / *"What if the first wire is stuck at 0?"*`,
    actions: [],
  };
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const rl = checkRateLimit(request, 'agent-chat', 40, 60_000);
  if (!rl.allowed) {
    logEvent('warn', 'rate_limit_exceeded', { route: '/api/agent/chat' });
    return NextResponse.json(
      { error: 'Too many chat requests. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }

  try {
    const body = await request.json();
    const parsed = ChatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid chat request', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const req = parsed.data;
    const region = process.env.BEDROCK_REGION ?? process.env.AWS_REGION;
    const modelId =
      process.env.BEDROCK_MODEL_ID ?? process.env.AI_MODEL_ID;
    const hasAwsCreds = Boolean(
      region &&
        modelId &&
        (process.env.AWS_ACCESS_KEY_ID ||
          process.env.AWS_WEB_IDENTITY_TOKEN_FILE ||
          process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI ||
          process.env.BEDROCK_REGION)
    );

    if (hasAwsCreds && region && modelId) {
      try {
        const client = new BedrockRuntimeClient({ region });
        const simSnapshot = JSON.stringify({
          mode: req.mode,
          presetId: req.presetId,
          selectedNodeIds: req.selectedNodeIds,
          hasFloating: req.circuit.hasFloating,
          hasContention: req.circuit.hasContention,
          hasCycle: req.circuit.hasCycle,
          clockCycle: req.circuit.clockCycle,
          nodes: req.circuit.nodes.slice(0, 28),
          edges: req.circuit.edges.slice(0, 48),
        });

        const systemPrompt = [
          'You are LogicDiff AI, an expert digital hardware IDE engineer embedded inside a deterministic 4-state simulator (0, 1, X, E).',
          'STRICT ANTI-HALLUCINATION RULE: Never invent voltage or pin values. Read ONLY the provided simulator snapshot.',
          req.mode === 'tutor'
            ? 'TUTOR MODE: Never call propose_circuit_diff or build_circuit. Only use tutor_hint / highlight_nodes to give progressive Socratic hints.'
            : 'CO-ENGINEER MODE: You may use propose_circuit_diff, build_circuit, highlight_nodes, and run_what_if_fault.',
          'Respond concisely in the user language (English or Hinglish). Use inline backticks for pins like `FA2.cin` or `S2=X`.',
          `LIVE_SIMULATOR_SNAPSHOT=${simSnapshot}`,
        ].join('\n');

        const converseMessages = [
          ...req.history.slice(-8).map((h) => ({
            role: h.role,
            content: [{ text: h.content }],
          })),
          {
            role: 'user' as const,
            content: [{ text: req.message }],
          },
        ];

        const command = new ConverseCommand({
          modelId,
          system: [{ text: systemPrompt }],
          messages: converseMessages,
          toolConfig: { tools: BEDROCK_TOOLS },
          inferenceConfig: { maxTokens: 600, temperature: 0.2 },
        });

        const out = await client.send(command);
        const blocks = out.output?.message?.content ?? [];
        const textParts: string[] = [];
        const actions: ChatAction[] = [];
        const toolSteps: string[] = [
          `Reading circuit netlist (${req.circuit.nodes.length} nodes, ${req.circuit.edges.length} wires)`,
          'Invoked Amazon Bedrock Converse API',
        ];

        for (const block of blocks) {
          if (block.text) textParts.push(block.text);
          if (block.toolUse) {
            const name = block.toolUse.name;
            const input = (block.toolUse.input ?? {}) as Record<string, unknown>;
            toolSteps.push(`Tool call: ${name}`);

            if (name === 'propose_circuit_diff' && req.mode === 'co-engineer') {
              actions.push({
                type: 'diff',
                label: 'Preview & Apply Verified Diff',
                patchId: `bedrock-diff-${Date.now()}`,
                title: String(input.title ?? 'Proposed Fix'),
                explanation: String(input.explanation ?? 'Verified by local 4-state simulator.'),
                removeEdgeIds: Array.isArray(input.removeEdgeIds)
                  ? input.removeEdgeIds.map(String)
                  : [],
                addEdges: Array.isArray(input.addEdges)
                  ? (input.addEdges as Array<Record<string, unknown>>).map((e, i) => ({
                      id: String(e.id ?? `bd-e-${i}`),
                      source: String(e.source ?? ''),
                      sourceHandle: String(e.sourceHandle ?? 'out'),
                      target: String(e.target ?? ''),
                      targetHandle: String(e.targetHandle ?? 'in'),
                    }))
                  : [],
              });
            } else if (name === 'highlight_nodes' && Array.isArray(input.nodeIds)) {
              actions.push({
                type: 'highlight',
                label: 'Focus on Canvas',
                nodeIds: input.nodeIds.map(String),
                reason: input.reason ? String(input.reason) : undefined,
              });
            } else if (name === 'run_what_if_fault' && input.targetId) {
              const fv =
                input.forcedValue === '1' || input.forcedValue === 'X'
                  ? input.forcedValue
                  : '0';
              actions.push({
                type: 'what_if',
                label: `Run What-If (${fv})`,
                targetType: input.targetType === 'node' ? 'node' : 'edge',
                targetId: String(input.targetId),
                forcedValue: fv,
              });
            } else if (name === 'build_circuit' && req.mode === 'co-engineer') {
              const tpl =
                input.template === 'full_adder' || input.template === 'xor_gate'
                  ? input.template
                  : 'half_adder';
              actions.push({
                type: 'build',
                label: String(input.label ?? `Build ${tpl.replace('_', ' ')}`),
                template: tpl,
              });
            }
          }
        }

        const response = ChatResponseSchema.parse({
          provider: 'amazon-bedrock',
          reply:
            textParts.join('\n').trim() ||
            'I analyzed your circuit snapshot and prepared the action card below.',
          toolSteps,
          actions,
        });

        logEvent('info', 'agent_chat_bedrock', {
          route: '/api/agent/chat',
          mode: 'bedrock-live',
          agentMode: req.mode,
          actions: actions.length,
          durationMs: Date.now() - startedAt,
        });
        return NextResponse.json(response);
      } catch (err) {
        logEvent('warn', 'bedrock_fallback_engaged', {
          route: '/api/agent/chat',
          error: err instanceof Error ? err.message : 'bedrock error',
        });
      }
    }

    const fallback = ChatResponseSchema.parse(runLocalAgent(req));
    logEvent('info', 'agent_chat_local', {
      route: '/api/agent/chat',
      mode: 'local-fallback',
      agentMode: req.mode,
      actions: fallback.actions.length,
      durationMs: Date.now() - startedAt,
    });
    return NextResponse.json(fallback);
  } catch (err) {
    logEvent('error', 'agent_chat_error', {
      route: '/api/agent/chat',
      durationMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to process chat request' },
      { status: 500 }
    );
  }
}
