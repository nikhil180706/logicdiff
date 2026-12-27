import { z } from 'zod';

export const ComponentKindSchema = z.enum([
  'vcc',
  'gnd',
  'clock',
  'probe',
  'tunnel',
  'switch',
  'button',
  'dip4',
  'const_byte',
  'led',
  'rgb_led',
  'hex7seg',
  'display8bit',
  'buzzer',
  'buffer',
  'tristate',
  'not',
  'and',
  'or',
  'nand',
  'nor',
  'xor',
  'xnor',
  'mux',
  'mux4',
  'demux2',
  'dec2to4',
  'shifter',
  'half_adder',
  'full_adder',
  'alu4',
  'alu8',
  'comparator',
  'sr_latch',
  'dff',
  'jkff',
  'tff',
  'reg4',
  'reg8',
  'counter',
  'ram',
  'rom',
  'control_unit',
  'inst_decoder',
]);

export const VisionComponentSchema = z.object({
  id: z.string().min(1),
  kind: ComponentKindSchema,
  label: z.string().min(1).max(20),
  confidence: z.number().min(0).max(1),
});

export const VisionConnectionSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  sourceHandle: z.string().min(1),
  target: z.string().min(1),
  targetHandle: z.string().min(1),
  confidence: z.number().min(0).max(1),
});

export const VisionNetlistSchema = z.object({
  components: z.array(VisionComponentSchema).max(24),
  connections: z.array(VisionConnectionSchema).max(60),
  overallConfidence: z.number().min(0).max(1),
  source: z.enum(['bedrock-vision', 'local-fallback']),
  warnings: z.array(z.string()).default([]),
});

export type VisionNetlist = z.infer<typeof VisionNetlistSchema>;

export const AgentToolRequestSchema = z.object({
  prompt: z.string().min(1).max(800),
  mode: z.enum(['co-engineer', 'tutor']),
  tool: z
    .enum([
      'diagnose_root_cause',
      'propose_circuit_diff',
      'run_what_if_query',
      'tutor_hint',
    ])
    .optional(),
  netlistSummary: z.object({
    nodeCount: z.number(),
    edgeCount: z.number(),
    hasFloating: z.boolean(),
    hasContention: z.boolean(),
    hasCycle: z.boolean(),
    labels: z.array(z.string()).max(60),
  }),
});

export const AgentToolResponseSchema = z.object({
  tool: z.enum([
    'diagnose_root_cause',
    'propose_circuit_diff',
    'run_what_if_query',
    'tutor_hint',
  ]),
  provider: z.enum(['amazon-bedrock', 'local-deterministic-fallback']),
  message: z.string(),
  recommendedAction: z.enum(['trace_diff', 'what_if_0', 'what_if_1', 'none']),
});

export const ProjectSaveSchema = z.object({
  title: z.string().min(1).max(80),
  presetId: z.string().optional(),
  netlistJson: z.string().min(2),
});

/* ---- Phase 6: Cursor-style AI Agent Chatbot Schemas (/api/agent/chat) ---- */

export const LogicValueSchema = z.enum(['0', '1', 'X', 'E']);

export const ChatHistoryItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().max(4000),
});

export const ChatNodeSnapshotSchema = z.object({
  id: z.string(),
  kind: ComponentKindSchema,
  label: z.string(),
  pinValues: z.record(z.string(), LogicValueSchema).optional(),
  busValue: z.number().optional(),
  lowConfidence: z.boolean().optional(),
});

export const ChatEdgeSnapshotSchema = z.object({
  id: z.string(),
  source: z.string(),
  sourceHandle: z.string().optional().nullable(),
  target: z.string(),
  targetHandle: z.string().optional().nullable(),
  value: LogicValueSchema.optional(),
  forcedFault: LogicValueSchema.optional().nullable(),
});

export const ChatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  mode: z.enum(['co-engineer', 'tutor']),
  presetId: z.string().optional(),
  history: z.array(ChatHistoryItemSchema).max(20).default([]),
  selectedNodeIds: z.array(z.string()).max(16).default([]),
  selectedEdgeIds: z.array(z.string()).max(16).default([]),
  circuit: z.object({
    nodes: z.array(ChatNodeSnapshotSchema).max(80),
    edges: z.array(ChatEdgeSnapshotSchema).max(160),
    hasFloating: z.boolean(),
    hasContention: z.boolean(),
    hasCycle: z.boolean(),
    clockCycle: z.number().default(0),
  }),
});

export const ChatActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('diff'),
    label: z.string(),
    patchId: z.string(),
    title: z.string(),
    explanation: z.string(),
    removeEdgeIds: z.array(z.string()).default([]),
    addEdges: z
      .array(
        z.object({
          id: z.string(),
          source: z.string(),
          sourceHandle: z.string(),
          target: z.string(),
          targetHandle: z.string(),
        })
      )
      .default([]),
  }),
  z.object({
    type: z.literal('highlight'),
    label: z.string(),
    nodeIds: z.array(z.string()),
    reason: z.string().optional(),
  }),
  z.object({
    type: z.literal('what_if'),
    label: z.string(),
    targetType: z.enum(['node', 'edge']),
    targetId: z.string(),
    forcedValue: LogicValueSchema,
  }),
  z.object({
    type: z.literal('build'),
    label: z.string(),
    template: z.enum(['half_adder', 'full_adder', 'xor_gate']),
  }),
]);

export const ChatResponseSchema = z.object({
  provider: z.enum(['amazon-bedrock', 'local-deterministic-fallback']),
  reply: z.string(),
  toolSteps: z.array(z.string()).default([]),
  actions: z.array(ChatActionSchema).default([]),
});

export type ChatRequest = z.infer<typeof ChatRequestSchema>;
export type ChatResponse = z.infer<typeof ChatResponseSchema>;
export type ChatAction = z.infer<typeof ChatActionSchema>;
