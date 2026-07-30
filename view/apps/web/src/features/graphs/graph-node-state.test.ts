import { describe, expect, it } from 'vitest';

import { deriveThreadNodeStates } from './graph-node-state.js';

describe('deriveThreadNodeStates', () => {
  it('marks the interrupted task as the current graph node', () => {
    const states = deriveThreadNodeStates({
      values: {},
      nextNodeIds: ['review_outline'],
      tasks: [
        {
          taskId: 'task-review',
          nodeName: 'review_outline',
          interrupts: [
            {
              interruptId: 'interrupt-review',
              value: { prompt: 'Approve the outline' },
              namespace: [],
            },
          ],
        },
      ],
      checkpoint: {},
      metadata: {},
      createdAt: '2026-07-29T00:00:00Z',
      interrupts: [],
    });

    expect(states).toEqual({
      review_outline: {
        nodeId: 'review_outline',
        status: 'interrupted',
      },
    });
  });

  it('marks scheduled nodes as running when no interrupt is pending', () => {
    const states = deriveThreadNodeStates({
      values: {},
      nextNodeIds: ['agent', 'tools'],
      tasks: [],
      checkpoint: {},
      metadata: {},
      createdAt: '2026-07-29T00:00:00Z',
      interrupts: [],
    });

    expect(states).toEqual({
      agent: { nodeId: 'agent', status: 'running' },
      tools: { nodeId: 'tools', status: 'running' },
    });
  });

  it('marks scheduled nodes as interrupted when the run is paused at a breakpoint', () => {
    const states = deriveThreadNodeStates(
      {
        values: {},
        nextNodeIds: ['agent'],
        tasks: [],
        checkpoint: {},
        metadata: {},
        createdAt: '2026-07-29T00:00:00Z',
        interrupts: [],
      },
      true,
    );

    expect(states).toEqual({
      agent: { nodeId: 'agent', status: 'interrupted' },
    });
  });

  it('marks the end node as completed for a terminal thread state', () => {
    const states = deriveThreadNodeStates({
      values: { result: 'done' },
      nextNodeIds: [],
      tasks: [],
      checkpoint: {},
      metadata: {},
      createdAt: '2026-07-29T00:00:00Z',
      interrupts: [],
    });

    expect(states).toEqual({
      __end__: { nodeId: '__end__', status: 'completed' },
    });
  });
});
