import type { DebuggerEvent } from '@langgraph-view/debugger-core';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function messageRole(value: Record<string, unknown>): 'human' | 'ai' | 'tool' | undefined {
  const role = value.type ?? value.role;
  if (role === 'human' || role === 'user') return 'human';
  if (role === 'ai' || role === 'assistant') return 'ai';
  if (role === 'tool') return 'tool';
  return undefined;
}

function stateMessages(values: unknown): readonly Record<string, unknown>[] {
  if (!isRecord(values) || !Array.isArray(values.messages)) return [];
  return values.messages.filter(isRecord).filter(messageRole).slice(-300);
}

function groupTurns(
  messages: readonly Record<string, unknown>[],
): readonly (readonly Record<string, unknown>[])[] {
  const turns: Record<string, unknown>[][] = [];
  for (const message of messages) {
    if (messageRole(message) === 'human' || turns.length === 0) turns.push([]);
    turns.at(-1)?.push(message);
  }
  return turns;
}

function toolInput(
  messages: readonly Record<string, unknown>[],
  toolMessage: Record<string, unknown>,
): unknown {
  const callId = toolMessage.tool_call_id;
  for (const message of [...messages].reverse()) {
    if (messageRole(message) !== 'ai' || !Array.isArray(message.tool_calls)) continue;
    const call = message.tool_calls
      .filter(isRecord)
      .find(
        (candidate) =>
          (typeof callId === 'string' && candidate.id === callId) ||
          (typeof toolMessage.name === 'string' && candidate.name === toolMessage.name),
      );
    if (call) return call.args ?? {};
  }
  return {};
}

function toolName(message: Record<string, unknown>): string {
  return typeof message.name === 'string' ? message.name : 'tool';
}

export function buildHistoricalThreadEvents(
  threadId: string,
  values: unknown,
): readonly DebuggerEvent[] {
  const events: DebuggerEvent[] = [];
  let sequence = 0;
  const eventId = () => `history-${threadId}-event-${String(++sequence)}`;
  const messages = stateMessages(values);

  if (messages.length === 0) {
    if (!isRecord(values) || 'messages' in values) return [];
    const runId = `history-${threadId}-1`;
    events.push({
      type: 'run.started',
      eventId: eventId(),
      sequence,
      runId,
      threadId,
    });
    events.push({
      type: 'node.completed',
      eventId: eventId(),
      sequence,
      nodeId: '__end__',
      payload: {
        event: 'on_chain_end',
        name: 'thread_state',
        run_id: runId,
        parent_ids: [],
        data: { output: values },
      },
    });
    events.push({ type: 'run.completed', eventId: eventId(), sequence });
    return events;
  }

  for (const [turnIndex, turnMessages] of groupTurns(messages).entries()) {
    const rootRunId = `history-${threadId}-${String(turnIndex + 1)}`;
    events.push({
      type: 'run.started',
      eventId: eventId(),
      sequence,
      runId: rootRunId,
      threadId,
    });
    const human = turnMessages.find((message) => messageRole(message) === 'human');
    events.push({
      type: 'node.started',
      eventId: eventId(),
      sequence,
      nodeId: '__start__',
      payload: {
        event: 'on_chain_start',
        name: '__start__',
        run_id: rootRunId,
        parent_ids: [],
        data: { input: { messages: human ? [human] : [] } },
      },
    });

    for (const [messageIndex, message] of turnMessages.entries()) {
      const role = messageRole(message);
      if (role === 'human' || !role) continue;
      const nodeId = role === 'tool' ? 'tools' : 'agent';
      const spanId = `${rootRunId}-${nodeId}-${String(messageIndex)}`;
      const lifecycle = role === 'tool' ? 'tool' : 'chain';
      events.push({
        type: 'node.started',
        eventId: eventId(),
        sequence,
        nodeId,
        payload: {
          event: `on_${lifecycle}_start`,
          name: role === 'tool' ? toolName(message) : nodeId,
          run_id: spanId,
          parent_ids: [rootRunId],
          data: { input: role === 'tool' ? toolInput(turnMessages, message) : {} },
        },
      });
      events.push({
        type: 'node.completed',
        eventId: eventId(),
        sequence,
        nodeId,
        payload: {
          event: `on_${lifecycle}_end`,
          name: role === 'tool' ? toolName(message) : nodeId,
          run_id: spanId,
          parent_ids: [rootRunId],
          data: { output: { messages: [message] } },
        },
      });
    }

    events.push({
      type: 'node.completed',
      eventId: eventId(),
      sequence,
      nodeId: '__end__',
      payload: {
        event: 'on_chain_end',
        name: '__start__',
        run_id: rootRunId,
        parent_ids: [],
        data: { output: { messages: turnMessages } },
      },
    });
    events.push({ type: 'run.completed', eventId: eventId(), sequence });
  }
  return events;
}
