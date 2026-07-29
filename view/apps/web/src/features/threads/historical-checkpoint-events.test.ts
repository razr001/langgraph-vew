import { describe, expect, it } from 'vitest';

import { buildHistoricalCheckpointEvents } from './historical-checkpoint-events.js';

describe('buildHistoricalCheckpointEvents', () => {
  it('reconstructs runs, completed nodes, and interrupts from checkpoint history', () => {
    const events = buildHistoricalCheckpointEvents('thread-1', [
      {
        checkpointId: 'checkpoint-2',
        createdAt: '2026-07-30T00:02:00Z',
        values: { outline: { title: 'React internals' } },
        nextNodeIds: ['review_outline'],
        metadata: { run_id: 'run-1', source: 'loop', step: 1 },
        tasks: [
          {
            taskId: 'task-review',
            nodeName: 'review_outline',
            interrupts: [{ value: { review: true }, namespace: [] }],
          },
        ],
      },
      {
        checkpointId: 'checkpoint-1',
        createdAt: '2026-07-30T00:01:00Z',
        values: { courseTitle: 'React internals' },
        nextNodeIds: ['generate_outline'],
        metadata: { run_id: 'run-1', source: 'loop', step: 0 },
        tasks: [
          {
            taskId: 'task-generate',
            nodeName: 'generate_outline',
            interrupts: [],
            result: { outline: { title: 'React internals' } },
          },
        ],
      },
      {
        checkpointId: 'checkpoint-input',
        createdAt: '2026-07-30T00:00:00Z',
        values: {},
        nextNodeIds: ['__start__'],
        metadata: { run_id: 'run-1', source: 'input', step: -1 },
        tasks: [
          {
            taskId: 'task-start',
            nodeName: '__start__',
            interrupts: [],
            result: { courseTitle: 'React internals' },
          },
        ],
      },
    ]);

    expect(events.find((event) => event.type === 'run.started')).toMatchObject({
      runId: 'run-1',
      threadId: 'thread-1',
    });
    expect(
      events.find(
        (event) => event.type === 'node.completed' && event.nodeId === 'generate_outline',
      ),
    ).toMatchObject({
      payload: { data: { output: { outline: { title: 'React internals' } } } },
    });
    expect(events.at(-1)).toMatchObject({
      type: 'run.interrupted',
      nodeId: 'review_outline',
    });
  });
});
