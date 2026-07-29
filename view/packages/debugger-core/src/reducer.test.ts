import { describe, expect, it } from 'vitest';

import {
  createDebuggerState,
  reduceDebuggerState,
  selectActiveNodeIds,
  selectCanCancel,
  selectLatestCheckpoint,
  type DebuggerEvent,
  type DebuggerState,
} from './index.js';

type DebuggerEventInput = DebuggerEvent extends infer Event
  ? Event extends DebuggerEvent
    ? Omit<Event, 'eventId' | 'sequence'>
    : never
  : never;

function event(value: DebuggerEventInput, sequence: number): DebuggerEvent {
  return { ...value, eventId: `event-${String(sequence)}`, sequence };
}

describe('reduceDebuggerState', () => {
  it('applies a complete run lifecycle deterministically', () => {
    const events: readonly DebuggerEvent[] = [
      event({ type: 'run.started', runId: 'run-1', threadId: 'thread-1' }, 1),
      event({ type: 'node.started', nodeId: 'agent' }, 2),
      event({ type: 'checkpoint.reached', checkpointId: 'cp-1', nodeId: 'agent' }, 3),
      event({ type: 'node.completed', nodeId: 'agent' }, 4),
      event({ type: 'run.completed' }, 5),
    ];

    const result = events.reduce(reduceDebuggerState, createDebuggerState());

    expect(result).toMatchObject({
      status: 'completed',
      runId: 'run-1',
      threadId: 'thread-1',
      cursor: 5,
      nodes: {
        agent: { status: 'completed' },
        __end__: { nodeId: '__end__', status: 'completed' },
      },
      diagnostics: [],
    });
    expect(selectLatestCheckpoint(result)).toMatchObject({ checkpointId: 'cp-1' });
    expect(selectActiveNodeIds(result)).toEqual([]);
    expect(selectCanCancel(result)).toBe(false);
  });

  it.each([
    ['run.completed', { type: 'run.completed' } as const, 'idle'],
    ['stream.reconnected', { type: 'stream.reconnected' } as const, 'idle'],
    ['node.completed', { type: 'node.completed', nodeId: 'agent' } as const, 'idle'],
  ])('records a stable diagnostic for illegal %s transitions', (_name, input, status) => {
    const result = reduceDebuggerState(createDebuggerState(), event(input, 1));

    expect(result.status).toBe(status);
    expect(result.diagnostics).toEqual([
      {
        code: 'ILLEGAL_TRANSITION',
        eventType: input.type,
        fromStatus: status,
        sequence: 1,
      },
    ]);
  });

  it('ignores duplicate event IDs and out-of-order stream events', () => {
    const started = event({ type: 'run.started', runId: 'run-1', threadId: 'thread-1' }, 1);
    const running = reduceDebuggerState(createDebuggerState(), started);
    const duplicateWithNewSequence = { ...started, sequence: 2 };
    const duplicate = reduceDebuggerState(running, duplicateWithNewSequence);
    const stale = reduceDebuggerState(
      duplicate,
      event({ type: 'run.failed', code: 'UPSTREAM_FAILED', message: 'late failure' }, 0),
    );

    expect(duplicate).toBe(running);
    expect(stale).toBe(running);
  });

  it('does not advance the cursor when a future event arrives before its predecessor', () => {
    const initial = createDebuggerState();
    const future = reduceDebuggerState(
      initial,
      event({ type: 'node.started', nodeId: 'agent' }, 2),
    );
    const started = reduceDebuggerState(
      future,
      event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
    );

    expect(future).toBe(initial);
    expect(started).toMatchObject({ status: 'running', cursor: 1 });
  });

  it('can resume reduction from a persisted stream cursor', () => {
    const initial = createDebuggerState({ cursor: 40 });
    const started = reduceDebuggerState(
      initial,
      event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 41),
    );

    expect(started).toMatchObject({ status: 'running', cursor: 41 });
  });

  it('supports interrupt, reconnect, resume, cancellation, and failure states', () => {
    const scenarios: readonly {
      readonly events: readonly DebuggerEvent[];
      readonly expected: string;
    }[] = [
      {
        events: [
          event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
          event(
            {
              type: 'run.interrupted',
              checkpointId: 'cp-1',
              interrupts: [
                {
                  interruptId: 'interrupt-1',
                  value: { question: 'Approve?' },
                  namespace: [],
                  nodeId: 'review',
                },
              ],
              nodeId: 'review',
            },
            2,
          ),
          event({ type: 'run.resumed' }, 3),
        ],
        expected: 'running',
      },
      {
        events: [
          event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
          event({ type: 'stream.disconnected', reason: 'network' }, 2),
          event({ type: 'stream.reconnected' }, 3),
        ],
        expected: 'running',
      },
      {
        events: [
          event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
          event({ type: 'run.cancel.requested' }, 2),
          event({ type: 'run.cancelled' }, 3),
        ],
        expected: 'cancelled',
      },
      {
        events: [
          event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
          event({ type: 'run.failed', code: 'MODEL_ERROR', message: 'provider failed' }, 2),
        ],
        expected: 'failed',
      },
    ];

    for (const scenario of scenarios) {
      const result = scenario.events.reduce(reduceDebuggerState, createDebuggerState());
      expect(result.status).toBe(scenario.expected);
      expect(result.diagnostics).toEqual([]);
    }
  });

  it('produces the same state when an applied prefix is replayed in arbitrary order', () => {
    const ordered: readonly DebuggerEvent[] = [
      event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
      event({ type: 'node.started', nodeId: 'agent' }, 2),
      event({ type: 'node.completed', nodeId: 'agent' }, 3),
      event({ type: 'run.completed' }, 4),
    ];
    const expected = ordered.reduce(reduceDebuggerState, createDebuggerState());
    const replayed = [...ordered, ...ordered].reduce(reduceDebuggerState, createDebuggerState());

    expect(replayed).toEqual(expected);
  });

  it('rejects every unsupported transition without changing lifecycle state', () => {
    const running = reduceDebuggerState(
      createDebuggerState(),
      event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
    );
    const terminal = reduceDebuggerState(running, event({ type: 'run.completed' }, 2));
    const cases: readonly {
      readonly state: DebuggerState;
      readonly input: DebuggerEventInput;
    }[] = [
      { state: running, input: { type: 'run.started', runId: 'r2', threadId: 't2' } },
      { state: createDebuggerState(), input: { type: 'node.started', nodeId: 'agent' } },
      {
        state: createDebuggerState(),
        input: { type: 'checkpoint.reached', checkpointId: 'cp-1', nodeId: 'agent' },
      },
      {
        state: createDebuggerState(),
        input: {
          type: 'run.interrupted',
          checkpointId: 'cp-1',
          interrupts: [],
          nodeId: 'agent',
        },
      },
      { state: createDebuggerState(), input: { type: 'run.resumed' } },
      {
        state: terminal,
        input: { type: 'stream.disconnected', reason: 'late disconnect' },
      },
      { state: createDebuggerState(), input: { type: 'run.cancel.requested' } },
      { state: createDebuggerState(), input: { type: 'run.cancelled' } },
      {
        state: createDebuggerState(),
        input: { type: 'run.failed', code: 'FAILED', message: 'not running' },
      },
    ];

    for (const testCase of cases) {
      const result = reduceDebuggerState(
        testCase.state,
        event(testCase.input, testCase.state.cursor + 1),
      );
      expect(result.status).toBe(testCase.state.status);
      expect(result.diagnostics.at(-1)?.code).toBe('ILLEGAL_TRANSITION');
    }
  });

  it('tracks active nodes, node failures, and unique checkpoints', () => {
    const events: readonly DebuggerEvent[] = [
      event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
      event({ type: 'node.started', nodeId: 'agent' }, 2),
      event({ type: 'checkpoint.reached', checkpointId: 'cp-1', nodeId: 'agent' }, 3),
      {
        ...event({ type: 'checkpoint.reached', checkpointId: 'cp-1', nodeId: 'agent' }, 4),
        eventId: 'unique-duplicate-checkpoint',
      },
    ];
    const checkpointed = events.reduce(reduceDebuggerState, createDebuggerState());

    expect(selectActiveNodeIds(checkpointed)).toEqual(['agent']);
    expect(selectCanCancel(checkpointed)).toBe(true);
    expect(checkpointed.checkpoints).toHaveLength(1);

    const failed = reduceDebuggerState(
      checkpointed,
      event(
        {
          type: 'run.failed',
          code: 'MODEL_ERROR',
          message: 'provider failed',
          nodeId: 'agent',
        },
        5,
      ),
    );
    expect(failed.nodes.agent?.status).toBe('failed');
  });

  it('diagnoses a reconnect event when its prior state is unavailable', () => {
    const state = {
      ...createDebuggerState(),
      status: 'reconnecting' as const,
    };

    const result = reduceDebuggerState(state, event({ type: 'stream.reconnected' }, 1));

    expect(result.diagnostics[0]?.code).toBe('ILLEGAL_TRANSITION');
  });

  it('returns interrupted nodes to running when execution resumes', () => {
    const events: readonly DebuggerEvent[] = [
      event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
      event({ type: 'node.started', nodeId: 'review' }, 2),
      event(
        {
          type: 'run.interrupted',
          checkpointId: 'cp-1',
          interrupts: [
            {
              interruptId: 'interrupt-1',
              value: 'Review',
              namespace: [],
              nodeId: 'review',
            },
          ],
          nodeId: 'review',
        },
        3,
      ),
      event({ type: 'run.resumed' }, 4),
      event({ type: 'node.completed', nodeId: 'review' }, 5),
    ];

    const result = events.reduce(reduceDebuggerState, createDebuggerState());

    expect(result.nodes.review?.status).toBe('completed');
    expect(result.pendingInterrupts).toEqual([]);
    expect(result.diagnostics).toEqual([]);
  });

  it('does not leave an interrupted node active when the resumed run completes', () => {
    const events: readonly DebuggerEvent[] = [
      event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
      event({ type: 'node.started', nodeId: 'review_outline' }, 2),
      event(
        {
          type: 'run.interrupted',
          interrupts: [
            {
              interruptId: 'interrupt-1',
              value: 'Review',
              namespace: [],
              nodeId: 'review_outline',
            },
          ],
          nodeId: 'review_outline',
        },
        3,
      ),
      event({ type: 'run.started', runId: 'r2', threadId: 't1' }, 4),
      event({ type: 'run.completed' }, 5),
    ];

    const result = events.reduce(reduceDebuggerState, createDebuggerState());

    expect(result.nodes.review_outline?.status).toBe('completed');
    expect(result.nodes.__end__?.status).toBe('completed');
    expect(selectActiveNodeIds(result)).toEqual([]);
  });

  it('accepts new run metadata when an interrupted run continues', () => {
    const interrupted = [
      event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
      event({ type: 'node.started', nodeId: 'review' }, 2),
      event(
        {
          type: 'run.interrupted',
          interrupts: [
            {
              interruptId: 'interrupt-1',
              value: 'Review',
              namespace: [],
              nodeId: 'review',
            },
          ],
          nodeId: 'review',
        },
        3,
      ),
    ].reduce(reduceDebuggerState, createDebuggerState());

    const resumed = reduceDebuggerState(
      interrupted,
      event({ type: 'run.started', runId: 'r2', threadId: 't1' }, 4),
    );

    expect(resumed.status).toBe('running');
    expect(resumed.runId).toBe('r2');
    expect(resumed.nodes.review?.status).toBe('running');
    expect(resumed.pendingInterrupts).toEqual([]);
    expect(resumed.diagnostics).toEqual([]);
  });

  it('tracks pending interrupts separately from an optional checkpoint', () => {
    const started = reduceDebuggerState(
      createDebuggerState(),
      event({ type: 'run.started', runId: 'r1', threadId: 't1' }, 1),
    );
    const interrupted = reduceDebuggerState(
      started,
      event(
        {
          type: 'run.interrupted',
          interrupts: [
            {
              interruptId: 'interrupt-1',
              value: { action: 'delete' },
              namespace: ['review:1'],
              nodeId: 'review',
              taskId: 'task-1',
            },
          ],
          nodeId: 'review',
        },
        2,
      ),
    );

    expect(interrupted.checkpoints).toEqual([]);
    expect(interrupted.pendingInterrupts).toEqual([
      {
        interruptId: 'interrupt-1',
        value: { action: 'delete' },
        namespace: ['review:1'],
        nodeId: 'review',
        taskId: 'task-1',
      },
    ]);
  });
});
