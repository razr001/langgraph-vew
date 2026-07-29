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
  return values.messages.filter(isRecord).filter(messageRole).slice(-500);
}

export function buildHistoricalThreadEvents(
  threadId: string,
  values: unknown,
): readonly DebuggerEvent[] {
  const events: DebuggerEvent[] = [];
  let sequence = 0;
  let turn = 0;
  let hasOpenTurn = false;
  const eventId = () => `history-${threadId}-${String(++sequence)}`;

  function startTurn(): void {
    turn += 1;
    hasOpenTurn = true;
    events.push({
      type: 'run.started',
      eventId: eventId(),
      sequence,
      runId: `history-${threadId}-${String(turn)}`,
      threadId,
    });
  }

  function completeTurn(): void {
    if (!hasOpenTurn) return;
    events.push({ type: 'run.completed', eventId: eventId(), sequence });
    hasOpenTurn = false;
  }

  for (const message of stateMessages(values)) {
    const role = messageRole(message);
    if (role === 'human') {
      completeTurn();
      startTurn();
      events.push({
        type: 'node.started',
        eventId: eventId(),
        sequence,
        nodeId: '__start__',
        payload: { data: { input: { messages: [message] } } },
      });
      continue;
    }
    if (!hasOpenTurn) startTurn();
    events.push({
      type: 'node.completed',
      eventId: eventId(),
      sequence,
      nodeId: role === 'tool' ? 'tools' : 'agent',
      payload: { data: { output: { messages: [message] } } },
    });
  }
  completeTurn();
  return events;
}
