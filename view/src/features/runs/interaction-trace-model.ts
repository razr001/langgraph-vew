import type { DebuggerEvent } from '@/lib/debugger';

export type TraceRole = 'human' | 'ai' | 'tool';

export interface ToolCall {
  readonly name: string;
  readonly args?: unknown;
}

export interface InteractionStep {
  readonly id: string;
  readonly eventId: string;
  readonly nodeId: string;
  readonly role: TraceRole;
  readonly content?: string | undefined;
  readonly toolName?: string | undefined;
  readonly toolCalls?: readonly ToolCall[] | undefined;
  readonly value?: unknown;
}

export interface InteractionTurn {
  readonly number: number;
  readonly runId?: string | undefined;
  readonly steps: readonly InteractionStep[];
}

interface NormalizedMessage {
  readonly role: TraceRole;
  readonly content?: string | undefined;
  readonly toolName?: string | undefined;
  readonly toolCalls?: readonly ToolCall[] | undefined;
}

type NormalizedStep = NormalizedMessage | { readonly role: TraceRole; readonly value: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readContent(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined;
  if (!Array.isArray(value)) return undefined;
  const text = value
    .slice(0, 100)
    .flatMap((part) => {
      if (typeof part === 'string') return [part];
      if (!isRecord(part) || typeof part.text !== 'string') return [];
      return [part.text];
    })
    .join('\n')
    .trim();
  return text || undefined;
}

function readToolCalls(value: unknown): readonly ToolCall[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((call) =>
    isRecord(call) && typeof call.name === 'string' ? [{ name: call.name, args: call.args }] : [],
  );
}

function normalizeMessage(value: Record<string, unknown>): NormalizedMessage | undefined {
  const rawRole = value.type ?? value.role;
  const role =
    rawRole === 'human' || rawRole === 'user'
      ? 'human'
      : rawRole === 'ai' || rawRole === 'assistant'
        ? 'ai'
        : rawRole === 'tool'
          ? 'tool'
          : undefined;
  if (!role) return undefined;

  return {
    role,
    content: readContent(value.content),
    ...(role === 'ai' ? { toolCalls: readToolCalls(value.tool_calls ?? value.toolCalls) } : {}),
    ...(role === 'tool' && typeof value.name === 'string' ? { toolName: value.name } : {}),
  };
}

function findMessages(value: unknown): readonly NormalizedMessage[] {
  const messages: NormalizedMessage[] = [];
  let visited = 0;

  function visit(candidate: unknown, depth: number): void {
    if (depth > 8 || visited >= 500) return;
    visited += 1;
    if (Array.isArray(candidate)) {
      for (const item of candidate.slice(0, 100)) visit(item, depth + 1);
      return;
    }
    if (!isRecord(candidate)) return;
    const message = normalizeMessage(candidate);
    if (message) {
      messages.push(message);
      return;
    }
    for (const nested of Object.values(candidate).slice(0, 100)) visit(nested, depth + 1);
  }

  visit(value, 0);
  return messages;
}

function eventMessage(event: DebuggerEvent): NormalizedMessage | undefined {
  if (!('payload' in event) || !isRecord(event.payload)) return undefined;
  const data = isRecord(event.payload.data) ? event.payload.data : event.payload;
  const source =
    event.type === 'node.started'
      ? (data.input ?? data)
      : event.type === 'node.completed'
        ? (data.output ?? data)
        : event.payload;
  const messages = findMessages(source);
  if (event.type === 'node.started') {
    return messages.findLast((message) => message.role === 'human');
  }
  return messages.at(-1);
}

function genericEventValue(
  event: DebuggerEvent,
): { readonly role: TraceRole; readonly value: unknown } | undefined {
  if (
    (event.type !== 'node.started' && event.type !== 'node.completed') ||
    !('payload' in event) ||
    !isRecord(event.payload)
  ) {
    return undefined;
  }
  const data = isRecord(event.payload.data) ? event.payload.data : event.payload;
  if (event.type === 'node.started' && data.input !== undefined) {
    return {
      role: event.nodeId === '__start__' ? 'human' : 'ai',
      value: data.input,
    };
  }
  if (event.type === 'node.completed' && event.nodeId !== '__end__' && data.output !== undefined) {
    return { role: 'ai', value: data.output };
  }
  return undefined;
}

function sameStep(left: InteractionStep | undefined, right: InteractionStep): boolean {
  return (
    left?.role === right.role &&
    left.content === right.content &&
    left.toolName === right.toolName &&
    JSON.stringify(left.toolCalls ?? []) === JSON.stringify(right.toolCalls ?? []) &&
    JSON.stringify(left.value) === JSON.stringify(right.value)
  );
}

// The `events` stream mode emits lifecycle frames for every nested runnable,
// not only graph nodes: the compiled graph root (default name "LangGraph"),
// chat models, tools, prompt templates, message trimmers, and so on.
// Reconstructed (historical) events carry no LangGraph stream metadata and are
// already scoped to graph nodes. For live events, keep only the graph-node-level
// frames so the Interact trace matches the checkpoint-history view.
function isGraphLevelNodeEvent(event: DebuggerEvent): boolean {
  if (!('payload' in event) || !isRecord(event.payload)) return true;
  if (!isRecord(event.payload.metadata)) return true;
  if (!('nodeId' in event)) return true;
  const nodeId = event.nodeId;
  if (nodeId === '__start__' || nodeId === '__end__') return true;
  const langgraphNode = event.payload.metadata.langgraph_node;
  if (typeof langgraphNode === 'string') {
    // Keep the node's own runnable (name === node) and drop internal runnables
    // whose name differs from their containing graph node.
    return langgraphNode === nodeId;
  }
  // No `langgraph_node` metadata: this is the compiled graph root (or a runtime
  // that does not tag nodes). Exclude the root, identified by having no parent
  // run; keep any other unclassifiable frame so nodes are not lost.
  const parentIds = Array.isArray(event.payload.parent_ids) ? event.payload.parent_ids : [];
  return parentIds.length > 0;
}

interface RawItem {
  readonly origin: 'started' | 'completed';
  readonly eventId: string;
  readonly nodeId: string;
  readonly normalized: NormalizedStep;
}

function buildStep(item: RawItem): InteractionStep {
  return {
    id: `${item.eventId}:${item.normalized.role}`,
    eventId: item.eventId,
    nodeId: item.normalized.role === 'human' ? '__start__' : item.nodeId,
    ...item.normalized,
  };
}

export function buildInteractionTurns(
  events: readonly DebuggerEvent[],
): readonly InteractionTurn[] {
  const turns: { number: number; runId?: string; raw: RawItem[] }[] = [];
  let current: (typeof turns)[number] | undefined;
  // Tracks whether the current turn is paused (checkpoint/HITL interrupt). A
  // `run.started` while paused is a resume and continues the same turn; only a
  // `run.completed`/`run.failed` closes the turn so the next run starts a new one.
  let turnPaused = false;

  for (const event of events.slice(-1000)) {
    if (event.type === 'run.started') {
      if (current && turnPaused) {
        turnPaused = false;
        continue;
      }
      current = { number: turns.length + 1, runId: event.runId, raw: [] };
      turns.push(current);
      turnPaused = false;
      continue;
    }
    if (event.type === 'run.interrupted') {
      turnPaused = true;
    } else if (event.type === 'run.completed' || event.type === 'run.failed') {
      turnPaused = false;
    }
    if (!current) {
      current = { number: turns.length + 1, raw: [] };
      turns.push(current);
    }

    // __start__ is a synthetic pass-through node; its node.completed event
    // echoes the input already shown by the node.started human step and can
    // arrive after later nodes, so never render it as a separate step.
    if (event.type === 'node.completed' && 'nodeId' in event && event.nodeId === '__start__') {
      continue;
    }
    if (event.type !== 'node.started' && event.type !== 'node.completed') continue;
    if (!isGraphLevelNodeEvent(event)) continue;

    const message = eventMessage(event);
    const generic = message ? undefined : genericEventValue(event);
    const normalized = message ?? generic;
    if (!normalized) continue;

    const nodeId =
      normalized.role === 'human'
        ? '__start__'
        : 'nodeId' in event
          ? event.nodeId
          : normalized.role === 'tool'
            ? 'tools'
            : 'agent';
    current.raw.push({
      origin: event.type === 'node.started' ? 'started' : 'completed',
      eventId: event.eventId,
      nodeId,
      normalized,
    });
  }

  return turns
    .map((turn) => {
      const completedNodeIds = new Set(
        turn.raw.filter((item) => item.origin === 'completed').map((item) => item.nodeId),
      );
      const steps: InteractionStep[] = [];
      for (const item of turn.raw) {
        const isHuman = item.normalized.role === 'human';
        // A non-__start__ node's started event only echoes its input/state.
        // When the node also completes in this turn, the completed step carries
        // the output, so drop the redundant started step to match the
        // checkpoint-history view (one entry per node).
        if (
          item.origin === 'started' &&
          item.nodeId !== '__start__' &&
          completedNodeIds.has(item.nodeId)
        ) {
          continue;
        }
        if (isHuman && steps.some((step) => step.role === 'human')) continue;
        const step = buildStep(item);
        if (!sameStep(steps.at(-1), step)) steps.push(step);
      }
      // __start__ can stream after the first node (subgraph plumbing), so force
      // the human/input step to lead the turn regardless of arrival order.
      steps.sort((left, right) => {
        if (left.role === 'human' && right.role !== 'human') return -1;
        if (right.role === 'human' && left.role !== 'human') return 1;
        return 0;
      });
      return { number: turn.number, ...(turn.runId ? { runId: turn.runId } : {}), steps };
    })
    .filter((turn) => turn.steps.length > 0)
    .slice(-50);
}
