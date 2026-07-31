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

export function buildInteractionTurns(
  events: readonly DebuggerEvent[],
): readonly InteractionTurn[] {
  const turns: { number: number; runId?: string; steps: InteractionStep[] }[] = [];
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
      current = { number: turns.length + 1, runId: event.runId, steps: [] };
      turns.push(current);
      turnPaused = false;
      continue;
    }
    if (event.type === 'run.interrupted') {
      turnPaused = true;
    } else if (event.type === 'run.completed' || event.type === 'run.failed') {
      turnPaused = false;
    }
    current ??= { number: turns.length + 1, steps: [] };
    if (!turns.includes(current)) turns.push(current);

    // __start__ is a synthetic pass-through node; its node.completed event
    // echoes the input already shown by the node.started human step and can
    // arrive after later nodes, so never render it as a separate step.
    if (event.type === 'node.completed' && 'nodeId' in event && event.nodeId === '__start__') {
      continue;
    }

    const message = eventMessage(event);
    const generic = message ? undefined : genericEventValue(event);
    const normalized = message ?? generic;
    if (!normalized) continue;
    if (
      event.type === 'node.started' &&
      normalized.role === 'human' &&
      current.steps.some((step) => step.role === 'human')
    ) {
      continue;
    }
    if (
      event.type !== 'node.started' &&
      event.type !== 'node.completed' &&
      event.type !== 'run.completed'
    ) {
      continue;
    }

    const nodeId =
      normalized.role === 'human'
        ? '__start__'
        : 'nodeId' in event
          ? event.nodeId
          : normalized.role === 'tool'
            ? 'tools'
            : 'agent';
    const step: InteractionStep = {
      id: `${event.eventId}:${normalized.role}`,
      eventId: event.eventId,
      nodeId,
      ...normalized,
    };
    if (!sameStep(current.steps.at(-1), step)) current.steps.push(step);
  }

  return turns.filter((turn) => turn.steps.length > 0).slice(-50);
}
