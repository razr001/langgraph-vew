import type { DebuggerEvent } from '@langgraph-view/debugger-core';

export type TraceSpanKind = 'chain' | 'model' | 'tool';
export type TraceSpanStatus = 'running' | 'completed' | 'interrupted';

export interface TraceAttributes {
  readonly event: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly parentIds: readonly string[];
  readonly runId: string;
}

export interface TraceSpan {
  readonly id: string;
  readonly parentId?: string | undefined;
  readonly name: string;
  readonly kind: TraceSpanKind;
  readonly status: TraceSpanStatus;
  readonly input?: unknown;
  readonly output?: unknown;
  readonly attributes: TraceAttributes;
  readonly eventId: string;
  readonly sequence: number;
}

export interface TraceTurn {
  readonly number: number;
  readonly runId: string;
  readonly name: string;
  readonly input?: unknown;
  readonly output?: unknown;
  readonly attributes?: TraceAttributes | undefined;
  readonly spans: readonly TraceSpan[];
}

interface LifecycleFrame {
  readonly event: string;
  readonly runId: string;
  readonly parentIds: readonly string[];
  readonly name: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly value: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readLifecycle(event: DebuggerEvent): LifecycleFrame | undefined {
  if (
    (event.type !== 'node.started' && event.type !== 'node.completed') ||
    !isRecord(event.payload) ||
    typeof event.payload.event !== 'string' ||
    typeof event.payload.run_id !== 'string'
  ) {
    return undefined;
  }
  const data = isRecord(event.payload.data) ? event.payload.data : {};
  return {
    event: event.payload.event,
    runId: event.payload.run_id,
    parentIds: Array.isArray(event.payload.parent_ids)
      ? event.payload.parent_ids.filter((value): value is string => typeof value === 'string')
      : [],
    name: typeof event.payload.name === 'string' ? event.payload.name : event.nodeId,
    metadata: isRecord(event.payload.metadata) ? event.payload.metadata : {},
    value: event.type === 'node.started' ? data.input : data.output,
  };
}

function spanKind(lifecycle: string): TraceSpanKind {
  if (lifecycle.includes('chat_model')) return 'model';
  if (lifecycle.includes('tool')) return 'tool';
  return 'chain';
}

function attributes(frame: LifecycleFrame): TraceAttributes {
  return {
    event: frame.event,
    metadata: frame.metadata,
    parentIds: frame.parentIds,
    runId: frame.runId,
  };
}

export function buildTraceTurns(
  events: readonly DebuggerEvent[],
  assistantName: string,
): readonly TraceTurn[] {
  const grouped: {
    runId: string;
    number: number;
    events: DebuggerEvent[];
  }[] = [];
  let current: (typeof grouped)[number] | undefined;

  for (const event of events.slice(-1000)) {
    if (event.type === 'run.started') {
      current = { runId: event.runId, number: grouped.length + 1, events: [] };
      grouped.push(current);
      continue;
    }
    current?.events.push(event);
  }

  return grouped.slice(-50).map((turn) => {
    const spans = new Map<string, TraceSpan>();
    let rootInput: unknown;
    let rootOutput: unknown;
    let rootAttributes: TraceAttributes | undefined;

    for (const event of turn.events) {
      if (event.type === 'run.interrupted') {
        for (const [spanId, span] of spans) {
          if (span.status === 'running') {
            spans.set(spanId, { ...span, status: 'interrupted' });
          }
        }
        continue;
      }
      const frame = readLifecycle(event);
      if (!frame) continue;
      if (frame.runId === turn.runId) {
        if (event.type === 'node.started') rootInput = frame.value;
        if (event.type === 'node.completed') rootOutput = frame.value;
        rootAttributes = attributes(frame);
        continue;
      }

      const existing = spans.get(frame.runId);
      const parentId = frame.parentIds.at(-1);
      spans.set(frame.runId, {
        id: frame.runId,
        ...(parentId ? { parentId } : {}),
        name: frame.name,
        kind: spanKind(frame.event),
        status: event.type === 'node.completed' ? 'completed' : 'running',
        input: event.type === 'node.started' ? frame.value : existing?.input,
        output: event.type === 'node.completed' ? frame.value : existing?.output,
        attributes: attributes(frame),
        eventId: event.eventId,
        sequence: existing?.sequence ?? event.sequence,
      });
    }

    return {
      number: turn.number,
      runId: turn.runId,
      name: assistantName,
      input: rootInput,
      output: rootOutput,
      attributes: rootAttributes,
      spans: [...spans.values()].sort((left, right) => left.sequence - right.sequence),
    };
  });
}
