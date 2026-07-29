import { describe, expect, it } from 'vitest';

import { buildHistoricalThreadEvents } from './historical-thread-events.js';

describe('buildHistoricalThreadEvents', () => {
  it('preserves non-message state as a historical trace turn', () => {
    const values = {
      courseTitle: 'React internals',
      outlineApproved: true,
    };
    const events = buildHistoricalThreadEvents('thread-state', values);

    expect(events.map((event) => event.type)).toEqual([
      'run.started',
      'node.completed',
      'run.completed',
    ]);
    expect(events[1]).toMatchObject({
      type: 'node.completed',
      nodeId: '__end__',
      payload: {
        event: 'on_chain_end',
        name: 'thread_state',
        run_id: 'history-thread-state-1',
        parent_ids: [],
        data: { output: values },
      },
    });
  });

  it('reconstructs multiple interaction turns from persisted state messages', () => {
    const events = buildHistoricalThreadEvents('thread-1', {
      messages: [
        { type: 'human', content: 'weather in sf' },
        { type: 'ai', content: '', tool_calls: [{ name: 'search', args: { query: 'sf' } }] },
        { type: 'tool', name: 'search', content: '60 degrees' },
        { type: 'ai', content: 'It is 60 degrees.' },
        { type: 'human', content: 'what about tomorrow?' },
        { type: 'ai', content: 'Foggy tomorrow.' },
      ],
    });

    expect(events.filter((event) => event.type === 'run.started')).toHaveLength(2);
    const start = events.find(
      (event) => event.type === 'node.started' && event.nodeId === '__start__',
    );
    expect(start?.payload).toEqual({
      event: 'on_chain_start',
      name: '__start__',
      run_id: 'history-thread-1-1',
      parent_ids: [],
      data: { input: { messages: [{ type: 'human', content: 'weather in sf' }] } },
    });
    const tool = events.find(
      (event) => event.type === 'node.completed' && event.nodeId === 'tools',
    );
    expect(tool?.payload).toEqual({
      event: 'on_tool_end',
      name: 'search',
      run_id: 'history-thread-1-1-tools-2',
      parent_ids: ['history-thread-1-1'],
      data: {
        output: {
          messages: [{ type: 'tool', name: 'search', content: '60 degrees' }],
        },
      },
    });
  });

  it('bounds malformed or deeply nested state', () => {
    expect(buildHistoricalThreadEvents('thread-1', { messages: 'invalid' })).toEqual([]);
    expect(
      buildHistoricalThreadEvents('thread-1', {
        messages: Array.from({ length: 2_000 }, () => ({ type: 'human', content: 'x' })),
      }).length,
    ).toBeLessThanOrEqual(1_500);
  });
});
