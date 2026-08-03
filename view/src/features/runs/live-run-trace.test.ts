import type { DebuggerEvent } from '@/lib/debugger';
import { describe, expect, it } from 'vitest';

import {
  isLiveRunSparse,
  selectHistoricalRunEvents,
  selectVisibleRunEvents,
  shouldPollThreadHistory,
  shouldLoadThreadHistory,
} from './live-run-trace';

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

  it('reconciles terminal runs with checkpoint history even after partial live output', () => {
    expect(
      isLiveRunSparse({
        runEvents: [runStarted(1), nodeStarted(2, '__start__'), nodeCompleted(3, 'agent')],
        status: 'completed',
        hasBreakpoints: false,
      }),
    ).toBe(true);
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

  it('preserves the live __start__ when reconstructed state has no renderable nodes', () => {
    const stateOnlyEvents: readonly DebuggerEvent[] = [
      runStarted(1),
      {
        type: 'node.completed',
        eventId: 'history-end',
        sequence: 2,
        nodeId: '__end__',
        payload: { data: { output: { courseTitle: 'Spring AI' } } },
      },
      { type: 'run.completed', eventId: 'history-complete', sequence: 3 },
    ];

    expect(
      selectVisibleRunEvents({
        activeThreadId: 'thread-1',
        liveThreadId: 'thread-1',
        runEvents: liveEvents,
        historicalEvents: stateOnlyEvents,
        liveRunSparse: true,
      }),
    ).toBe(liveEvents);
  });

  it('does not replace a new live turn with stale checkpoints from an earlier run', () => {
    const currentLiveEvents: readonly DebuggerEvent[] = [
      {
        type: 'run.started',
        eventId: 'live-run-2',
        sequence: 1,
        runId: 'run-2',
        threadId: 'thread-1',
      },
      nodeStarted(2, '__start__'),
    ];
    const staleHistory: readonly DebuggerEvent[] = [
      {
        type: 'run.started',
        eventId: 'history-run-1',
        sequence: 1,
        runId: 'run-1',
        threadId: 'thread-1',
      },
      nodeStarted(2, '__start__'),
      nodeCompleted(3, 'agent'),
    ];

    expect(
      selectVisibleRunEvents({
        activeThreadId: 'thread-1',
        liveThreadId: 'thread-1',
        runEvents: currentLiveEvents,
        historicalEvents: staleHistory,
        liveRunSparse: true,
      }),
    ).toBe(currentLiveEvents);
  });

  it('keeps the richer live trace until current-run checkpoints catch up', () => {
    const richLiveEvents: readonly DebuggerEvent[] = [
      runStarted(1),
      nodeStarted(2, '__start__'),
      nodeCompleted(3, 'agent'),
      nodeCompleted(4, 'tools'),
    ];
    const laggingHistory: readonly DebuggerEvent[] = [runStarted(1), nodeStarted(2, '__start__')];

    expect(
      selectVisibleRunEvents({
        activeThreadId: 'thread-1',
        liveThreadId: 'thread-1',
        runEvents: richLiveEvents,
        historicalEvents: laggingHistory,
        liveRunSparse: true,
      }),
    ).toBe(richLiveEvents);
  });
});

describe('thread history policy', () => {
  it('loads checkpoints for historical threads and sparse live runs', () => {
    expect(
      shouldLoadThreadHistory({
        connectionId: 'connection-1',
        activeThreadId: 'thread-old',
        isHistoricalThread: true,
        liveRunSparse: false,
      }),
    ).toBe(true);
    expect(
      shouldLoadThreadHistory({
        connectionId: 'connection-1',
        activeThreadId: 'thread-live',
        isHistoricalThread: false,
        liveRunSparse: true,
      }),
    ).toBe(true);
  });

  it('does not load checkpoints without an active connection/thread or for a rich live stream', () => {
    expect(
      shouldLoadThreadHistory({
        connectionId: undefined,
        activeThreadId: 'thread-1',
        isHistoricalThread: true,
        liveRunSparse: true,
      }),
    ).toBe(false);
    expect(
      shouldLoadThreadHistory({
        connectionId: 'connection-1',
        activeThreadId: undefined,
        isHistoricalThread: false,
        liveRunSparse: true,
      }),
    ).toBe(false);
    expect(
      shouldLoadThreadHistory({
        connectionId: 'connection-1',
        activeThreadId: 'thread-live',
        isHistoricalThread: false,
        liveRunSparse: false,
      }),
    ).toBe(false);
  });

  it('polls checkpoints only while a sparse live run is executing', () => {
    expect(shouldPollThreadHistory({ liveRunSparse: true, status: 'running' })).toBe(true);
    expect(shouldPollThreadHistory({ liveRunSparse: false, status: 'running' })).toBe(false);
    expect(shouldPollThreadHistory({ liveRunSparse: true, status: 'completed' })).toBe(false);
    expect(shouldPollThreadHistory({ liveRunSparse: true, status: 'interrupted' })).toBe(false);
  });

  it('prefers exact checkpoint node events and falls back to persisted state events', () => {
    const stateEvents: readonly DebuggerEvent[] = [runStarted(1), nodeCompleted(2, 'agent')];
    const checkpointEvents: readonly DebuggerEvent[] = [
      runStarted(1),
      nodeStarted(2, '__start__'),
      nodeCompleted(3, 'classify_intent'),
      nodeCompleted(4, 'generate_response'),
    ];

    expect(selectHistoricalRunEvents({ stateEvents, checkpointEvents })).toBe(checkpointEvents);
    expect(selectHistoricalRunEvents({ stateEvents, checkpointEvents: [] })).toBe(stateEvents);
  });
});
