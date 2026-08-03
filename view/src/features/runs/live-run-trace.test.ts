import type { DebuggerEvent } from '@/lib/debugger';
import { describe, expect, it } from 'vitest';

import { isLiveRunSparse, selectVisibleRunEvents } from './live-run-trace';

function runStarted(sequence: number): DebuggerEvent {
  return {
    type: 'run.started',
    eventId: `event-${String(sequence)}`,
    sequence,
    runId: 'run-1',
    threadId: 'thread-1',
  };
}

function nodeStarted(sequence: number, nodeId = 'agent'): DebuggerEvent {
  return {
    type: 'node.started',
    eventId: `event-${String(sequence)}`,
    sequence,
    nodeId,
    payload: {
      data: { input: { messages: [{ type: 'human', content: 'hello' }] } },
    },
  };
}

function nodeCompleted(sequence: number, nodeId = 'agent'): DebuggerEvent {
  return {
    type: 'node.completed',
    eventId: `event-${String(sequence)}`,
    sequence,
    nodeId,
    payload: { data: { output: { messages: [{ type: 'ai', content: 'done' }] } } },
  };
}

describe('isLiveRunSparse', () => {
  it('is false for a run with renderable output (events stream mode)', () => {
    expect(
      isLiveRunSparse({
        runEvents: [runStarted(1), nodeStarted(2), nodeCompleted(3)],
        status: 'running',
        hasBreakpoints: true,
      }),
    ).toBe(false);
  });

  it('is true while a breakpoint run is running with no node events', () => {
    expect(
      isLiveRunSparse({ runEvents: [runStarted(1)], status: 'running', hasBreakpoints: true }),
    ).toBe(true);
  });

  it('is true when a sparse run pauses, completes, fails, or is cancelled', () => {
    const runEvents = [runStarted(1)];
    expect(isLiveRunSparse({ runEvents, status: 'interrupted', hasBreakpoints: false })).toBe(true);
    expect(isLiveRunSparse({ runEvents, status: 'completed', hasBreakpoints: false })).toBe(true);
    expect(isLiveRunSparse({ runEvents, status: 'failed', hasBreakpoints: false })).toBe(true);
    expect(isLiveRunSparse({ runEvents, status: 'cancelled', hasBreakpoints: false })).toBe(true);
  });

  it('is true when terminal lifecycle events only contain internal runnables', () => {
    const internalModelEvent: DebuggerEvent = {
      type: 'node.completed',
      eventId: 'event-2',
      sequence: 2,
      nodeId: 'ChatOpenAI',
      payload: {
        metadata: { langgraph_node: 'agent' },
        parent_ids: ['graph-run'],
        data: { output: { messages: [{ type: 'ai', content: 'done' }] } },
      },
    };

    expect(
      isLiveRunSparse({
        runEvents: [runStarted(1), internalModelEvent],
        status: 'completed',
        hasBreakpoints: false,
      }),
    ).toBe(true);
  });

  it('is true after completion when the only renderable step is __start__', () => {
    const internalModelEvent: DebuggerEvent = {
      type: 'node.completed',
      eventId: 'event-3',
      sequence: 3,
      nodeId: 'ChatOpenAI',
      payload: {
        metadata: { langgraph_node: 'agent' },
        parent_ids: ['graph-run'],
        data: { output: { messages: [{ type: 'ai', content: 'done' }] } },
      },
    };

    expect(
      isLiveRunSparse({
        runEvents: [runStarted(1), nodeStarted(2, '__start__'), internalModelEvent],
        status: 'completed',
        hasBreakpoints: false,
      }),
    ).toBe(true);
  });

  it('is false for an events-mode run that just started (no flicker)', () => {
    expect(
      isLiveRunSparse({ runEvents: [runStarted(1)], status: 'running', hasBreakpoints: false }),
    ).toBe(false);
  });

  it('is false when idle with no run events', () => {
    expect(isLiveRunSparse({ runEvents: [], status: 'idle', hasBreakpoints: false })).toBe(false);
  });
});

describe('selectVisibleRunEvents', () => {
  const liveEvents: readonly DebuggerEvent[] = [runStarted(1), nodeStarted(2)];
  const historyEvents: readonly DebuggerEvent[] = [runStarted(1), nodeStarted(2), nodeCompleted(3)];

  it('returns no events when no thread is active', () => {
    expect(
      selectVisibleRunEvents({
        activeThreadId: undefined,
        liveThreadId: 'thread-1',
        runEvents: liveEvents,
        historicalEvents: historyEvents,
        liveRunSparse: true,
      }),
    ).toEqual([]);
  });

  it('uses historical events for a historical thread', () => {
    expect(
      selectVisibleRunEvents({
        activeThreadId: 'thread-old',
        liveThreadId: 'thread-1',
        runEvents: liveEvents,
        historicalEvents: historyEvents,
        liveRunSparse: false,
      }),
    ).toBe(historyEvents);
  });

  it('uses historical events for a sparse live run with loaded thread state', () => {
    expect(
      selectVisibleRunEvents({
        activeThreadId: 'thread-1',
        liveThreadId: 'thread-1',
        runEvents: liveEvents,
        historicalEvents: historyEvents,
        liveRunSparse: true,
      }),
    ).toBe(historyEvents);
  });

  it('falls back to live events when a sparse run has no thread state yet', () => {
    expect(
      selectVisibleRunEvents({
        activeThreadId: 'thread-1',
        liveThreadId: 'thread-1',
        runEvents: liveEvents,
        historicalEvents: [],
        liveRunSparse: true,
      }),
    ).toBe(liveEvents);
  });

  it('uses live events for a non-sparse live run', () => {
    expect(
      selectVisibleRunEvents({
        activeThreadId: 'thread-1',
        liveThreadId: 'thread-1',
        runEvents: liveEvents,
        historicalEvents: historyEvents,
        liveRunSparse: false,
      }),
    ).toBe(liveEvents);
  });
});
