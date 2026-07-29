import { describe, expect, it } from 'vitest';

import { buildHistoricalThreadEvents } from './historical-thread-events.js';

describe('buildHistoricalThreadEvents', () => {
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
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'node.started',
          nodeId: '__start__',
          payload: expect.objectContaining({
            event: 'on_chain_start',
            run_id: 'history-thread-1-1',
            parent_ids: [],
            data: { input: { messages: [{ type: 'human', content: 'weather in sf' }] } },
          }),
        }),
        expect.objectContaining({
          type: 'node.completed',
          nodeId: 'tools',
          payload: expect.objectContaining({
            event: 'on_tool_end',
            data: {
              output: {
                messages: [{ type: 'tool', name: 'search', content: '60 degrees' }],
              },
            },
          }),
        }),
      ]),
    );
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
