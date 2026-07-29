import * as z from 'zod';

import type { ContractResult, ContractSubject } from './diagnostics.js';

const jsonObjectSchema = z.record(z.string(), z.unknown());
const checkpointSchema = z.object({
  thread_id: z.string().optional(),
  checkpoint_ns: z.string().optional(),
  checkpoint_id: z.string().optional(),
  checkpoint_map: jsonObjectSchema.nullish(),
});
const interruptSchema = z.object({
  id: z.string().nullable().optional(),
  value: z.unknown(),
  resumable: z.boolean().optional(),
  ns: z.array(z.string()).optional(),
  when: z.string().optional(),
});
const threadTaskSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).optional(),
  error: z.string().nullish(),
  interrupts: z.array(interruptSchema).optional(),
  checkpoint: checkpointSchema.nullish(),
  state: z.unknown().optional(),
  result: z.unknown().optional(),
});

const runtimeInfoSchema = z
  .object({
    version: z.string(),
    langgraph_py_version: z.string().optional(),
    langgraph_js_version: z.string().optional(),
    flags: z.record(z.string(), z.boolean()),
    host: z.object({ kind: z.string() }).optional(),
    context: z.string().optional(),
  })
  .refine((value) => value.host !== undefined || value.context !== undefined, {
    path: ['host'],
  });

const assistantSchema = z.object({
  assistant_id: z.uuid(),
  graph_id: z.string().min(1),
  config: jsonObjectSchema,
  created_at: z.string(),
  updated_at: z.string(),
  metadata: jsonObjectSchema,
  name: z.string().optional(),
  description: z.string().nullable().optional(),
});

const graphNodeSchema = z.object({
  id: z.string().min(1),
  type: z.string().optional(),
  data: jsonObjectSchema.optional(),
});

const graphEdgeSchema = z.object({
  source: z.string().min(1),
  target: z.string().min(1),
  conditional: z.boolean().optional(),
});

const graphTopologySchema = z.object({
  nodes: z.array(graphNodeSchema),
  edges: z.array(graphEdgeSchema),
});

const graphSchemaSchema = z.object({
  graph_id: z.string().min(1),
  input_schema: jsonObjectSchema.nullish(),
  output_schema: jsonObjectSchema.nullish(),
  state_schema: jsonObjectSchema,
  config_schema: jsonObjectSchema.nullish(),
  context_schema: jsonObjectSchema.nullish(),
});

const threadStateSchema = z.object({
  values: z.union([jsonObjectSchema, z.array(jsonObjectSchema)]),
  next: z.array(z.string()),
  tasks: z.array(threadTaskSchema).optional(),
  checkpoint: checkpointSchema,
  metadata: jsonObjectSchema,
  created_at: z.string(),
  parent_checkpoint: checkpointSchema.nullable().optional(),
  interrupts: z.array(interruptSchema).optional(),
});
const threadSchema = z.object({
  thread_id: z.string().min(1),
  created_at: z.string(),
  updated_at: z.string(),
  metadata: jsonObjectSchema,
  status: z.enum(['idle', 'busy', 'interrupted', 'error']),
});

export interface RuntimeInfo {
  readonly serverVersion: string;
  readonly langGraphPythonVersion?: string | undefined;
  readonly langGraphJavaScriptVersion?: string | undefined;
  readonly hostKind: string;
  readonly flags: Readonly<Record<string, boolean>>;
}

export interface Assistant {
  readonly assistantId: string;
  readonly graphId: string;
  readonly name: string;
  readonly description?: string | undefined;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly metadata: Readonly<Record<string, unknown>>;
}

export interface GraphTopology {
  readonly nodes: readonly {
    readonly id: string;
    readonly type?: string | undefined;
    readonly name?: string | undefined;
  }[];
  readonly edges: readonly {
    readonly source: string;
    readonly target: string;
    readonly isConditional: boolean;
  }[];
}

export interface GraphSchema {
  readonly graphId: string;
  readonly input?: Readonly<Record<string, unknown>> | undefined;
  readonly output?: Readonly<Record<string, unknown>> | undefined;
  readonly state: Readonly<Record<string, unknown>>;
  readonly config?: Readonly<Record<string, unknown>> | undefined;
  readonly context?: Readonly<Record<string, unknown>> | undefined;
}

export interface Checkpoint {
  readonly threadId?: string | undefined;
  readonly namespace?: string | undefined;
  readonly checkpointId?: string | undefined;
  readonly map?: Readonly<Record<string, unknown>> | undefined;
}

export interface LangGraphInterrupt {
  readonly interruptId?: string | undefined;
  readonly value: unknown;
  readonly resumable?: boolean | undefined;
  readonly namespace: readonly string[];
  readonly when?: string | undefined;
}

export interface ThreadTask {
  readonly taskId: string;
  readonly nodeName?: string | undefined;
  readonly error?: string | undefined;
  readonly interrupts: readonly LangGraphInterrupt[];
  readonly checkpoint?: Checkpoint | undefined;
  readonly state?: unknown;
  readonly result?: unknown;
}

export interface ThreadState {
  readonly values: Readonly<Record<string, unknown>> | readonly Record<string, unknown>[];
  readonly nextNodeIds: readonly string[];
  readonly tasks: readonly ThreadTask[];
  readonly checkpoint: Checkpoint;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
  readonly parentCheckpoint?: Checkpoint | undefined;
  readonly interrupts: readonly LangGraphInterrupt[];
}

export interface Thread {
  readonly threadId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly status: 'idle' | 'busy' | 'interrupted' | 'error';
}

function parseContract<Input, Output>(
  schema: z.ZodType<Input>,
  input: unknown,
  subject: ContractSubject,
  normalize: (value: Input) => Output,
): ContractResult<Output> {
  const result = schema.safeParse(input);
  if (!result.success) {
    return {
      ok: false,
      error: {
        code: 'UPSTREAM_CONTRACT_INVALID',
        subject,
        issues: result.error.issues.map((issue) => ({
          path: issue.path.map(String),
          code: issue.code,
        })),
      },
    };
  }

  return { ok: true, value: normalize(result.data) };
}

function normalizeCheckpoint(checkpoint: z.infer<typeof checkpointSchema>): Checkpoint {
  return {
    threadId: checkpoint.thread_id,
    namespace: checkpoint.checkpoint_ns,
    checkpointId: checkpoint.checkpoint_id,
    map: checkpoint.checkpoint_map ?? undefined,
  };
}

function normalizeInterrupt(interrupt: z.infer<typeof interruptSchema>): LangGraphInterrupt {
  return {
    interruptId: interrupt.id ?? undefined,
    value: interrupt.value,
    namespace: interrupt.ns ?? [],
    resumable: interrupt.resumable,
    when: interrupt.when,
  };
}

export function parseRuntimeInfo(input: unknown): ContractResult<RuntimeInfo> {
  return parseContract(runtimeInfoSchema, input, 'runtime-info', (value) => ({
    serverVersion: value.version,
    langGraphPythonVersion: value.langgraph_py_version,
    langGraphJavaScriptVersion: value.langgraph_js_version,
    hostKind: value.host?.kind ?? value.context ?? 'unknown',
    flags: value.flags,
  }));
}

export function parseAssistant(input: unknown): ContractResult<Assistant> {
  return parseContract(assistantSchema, input, 'assistant', (value) => ({
    assistantId: value.assistant_id,
    graphId: value.graph_id,
    name: value.name ?? value.graph_id,
    description: value.description ?? undefined,
    createdAt: value.created_at,
    updatedAt: value.updated_at,
    metadata: value.metadata,
  }));
}

export function parseGraphTopology(input: unknown): ContractResult<GraphTopology> {
  return parseContract(graphTopologySchema, input, 'graph-topology', (value) => ({
    nodes: value.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      name: typeof node.data?.name === 'string' ? node.data.name : undefined,
    })),
    edges: value.edges.map((edge) => ({
      source: edge.source,
      target: edge.target,
      isConditional: edge.conditional ?? false,
    })),
  }));
}

export function parseGraphSchema(input: unknown): ContractResult<GraphSchema> {
  return parseContract(graphSchemaSchema, input, 'graph-schema', (value) => ({
    graphId: value.graph_id,
    input: value.input_schema ?? undefined,
    output: value.output_schema ?? undefined,
    state: value.state_schema,
    config: value.config_schema ?? undefined,
    context: value.context_schema ?? undefined,
  }));
}

export function parseThreadState(input: unknown): ContractResult<ThreadState> {
  return parseContract(threadStateSchema, input, 'thread-state', (value) => ({
    values: value.values,
    nextNodeIds: value.next,
    tasks: (value.tasks ?? []).map((task) => ({
      taskId: task.id,
      nodeName: task.name,
      error: task.error ?? undefined,
      interrupts: (task.interrupts ?? []).map(normalizeInterrupt),
      checkpoint: task.checkpoint ? normalizeCheckpoint(task.checkpoint) : undefined,
      state: task.state,
      result: task.result,
    })),
    checkpoint: normalizeCheckpoint(value.checkpoint),
    metadata: value.metadata,
    createdAt: value.created_at,
    parentCheckpoint: value.parent_checkpoint
      ? normalizeCheckpoint(value.parent_checkpoint)
      : undefined,
    interrupts: (value.interrupts ?? []).map(normalizeInterrupt),
  }));
}

export function parseThread(input: unknown): ContractResult<Thread> {
  return parseContract(threadSchema, input, 'thread', (value) => ({
    threadId: value.thread_id,
    createdAt: value.created_at,
    updatedAt: value.updated_at,
    metadata: value.metadata,
    status: value.status,
  }));
}
