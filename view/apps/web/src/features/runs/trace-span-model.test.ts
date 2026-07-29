import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { describe, expect, it } from 'vitest';

import { buildTraceTurns } from './trace-span-model.js';

function lifecycleEvent({
  event,
  name,
  parentIds,
  runId,
  sequence,
  type,
  value,
}: {
  readonly event: string;
  readonly name: string;
  readonly parentIds: readonly string[];
  readonly runId: string;
  readonly sequence: number;
  readonly type: 'node.started' | 'node.completed';
  readonly value: unknown;
}): DebuggerEvent {
  return {
    type,
    eventId: `event-${String(sequence)}`,
    sequence,
    nodeId: name,
    payload: {
      event,
      name,
      run_id: runId,
      parent_ids: parentIds,
      data: type === 'node.started' ? { input: value } : { output: value },
      metadata: { langgraph_node: name },
    },
  };
}

describe('trace span model', () => {
  it('reconstructs nested chain, model, and tool spans from run and parent IDs', () => {
    const events: readonly DebuggerEvent[] = [
      {
        type: 'run.started',
        eventId: 'event-1',
        sequence: 1,
        runId: 'run-root',
        threadId: 'thread-1',
      },
      lifecycleEvent({
        event: 'on_chain_start',
        name: 'weather_agent',
        parentIds: [],
        runId: 'run-root',
        sequence: 2,
        type: 'node.started',
        value: { messages: [{ type: 'human', content: 'weather in sf' }] },
      }),
      lifecycleEvent({
        event: 'on_chain_start',
        name: 'agent',
        parentIds: ['run-root'],
        runId: 'run-agent',
        sequence: 3,
        type: 'node.started',
        value: { messages: [{ type: 'human', content: 'weather in sf' }] },
      }),
      lifecycleEvent({
        event: 'on_chat_model_start',
        name: 'ChatOpenAI',
        parentIds: ['run-root', 'run-agent'],
        runId: 'run-model',
        sequence: 4,
        type: 'node.started',
        value: { messages: [[{ type: 'human', content: 'weather in sf' }]] },
      }),
      lifecycleEvent({
        event: 'on_chat_model_end',
        name: 'ChatOpenAI',
        parentIds: ['run-root', 'run-agent'],
        runId: 'run-model',
        sequence: 5,
        type: 'node.completed',
        value: { generations: [{ message: { type: 'ai', content: '' } }] },
      }),
      lifecycleEvent({
        event: 'on_chain_end',
        name: 'agent',
        parentIds: ['run-root'],
        runId: 'run-agent',
        sequence: 6,
        type: 'node.completed',
        value: { messages: [{ type: 'ai', content: '' }] },
      }),
      lifecycleEvent({
        event: 'on_tool_start',
        name: 'search',
        parentIds: ['run-root', 'run-tools'],
        runId: 'run-search',
        sequence: 7,
        type: 'node.started',
        value: { query: 'current weather San Francisco' },
      }),
      lifecycleEvent({
        event: 'on_tool_end',
        name: 'search',
        parentIds: ['run-root', 'run-tools'],
        runId: 'run-search',
        sequence: 8,
        type: 'node.completed',
        value: "It's 60 degrees and foggy.",
      }),
      lifecycleEvent({
        event: 'on_chain_end',
        name: 'weather_agent',
        parentIds: [],
        runId: 'run-root',
        sequence: 9,
        type: 'node.completed',
        value: {
          messages: [
            {
              type: 'ai',
              content: 'The current weather in San Francisco is 60°F and foggy.',
            },
          ],
        },
      }),
    ];

    expect(buildTraceTurns(events, 'weather_agent')).toMatchObject([
      {
        number: 1,
        runId: 'run-root',
        name: 'weather_agent',
        input: { messages: [{ type: 'human', content: 'weather in sf' }] },
        output: {
          messages: [
            {
              type: 'ai',
              content: 'The current weather in San Francisco is 60°F and foggy.',
            },
          ],
        },
        attributes: {
          event: 'on_chain_end',
          metadata: { langgraph_node: 'weather_agent' },
          parentIds: [],
          runId: 'run-root',
        },
        spans: [
          {
            id: 'run-agent',
            parentId: 'run-root',
            name: 'agent',
            kind: 'chain',
            status: 'completed',
            input: { messages: [{ type: 'human', content: 'weather in sf' }] },
            output: { messages: [{ type: 'ai', content: '' }] },
            eventId: 'event-6',
            sequence: 3,
          },
          {
            id: 'run-model',
            parentId: 'run-agent',
            name: 'ChatOpenAI',
            kind: 'model',
            status: 'completed',
            input: { messages: [[{ type: 'human', content: 'weather in sf' }]] },
            output: { generations: [{ message: { type: 'ai', content: '' } }] },
            eventId: 'event-5',
            sequence: 4,
          },
          {
            id: 'run-search',
            parentId: 'run-tools',
            name: 'search',
            kind: 'tool',
            status: 'completed',
            input: { query: 'current weather San Francisco' },
            output: "It's 60 degrees and foggy.",
            eventId: 'event-8',
            sequence: 7,
          },
        ],
      },
    ]);
  });

  it('keeps incomplete spans visible while a run is streaming', () => {
    const events: readonly DebuggerEvent[] = [
      {
        type: 'run.started',
        eventId: 'event-1',
        sequence: 1,
        runId: 'run-root',
        threadId: 'thread-1',
      },
      lifecycleEvent({
        event: 'on_chain_start',
        name: 'agent',
        parentIds: ['run-root'],
        runId: 'run-agent',
        sequence: 2,
        type: 'node.started',
        value: { messages: [] },
      }),
    ];

    expect(buildTraceTurns(events, 'weather_agent')[0]?.spans[0]).toMatchObject({
      id: 'run-agent',
      status: 'running',
      output: undefined,
    });
  });

  it('marks open spans as interrupted when the run pauses for review', () => {
    const events: readonly DebuggerEvent[] = [
      {
        type: 'run.started',
        eventId: 'event-1',
        sequence: 1,
        runId: 'run-root',
        threadId: 'thread-1',
      },
      lifecycleEvent({
        event: 'on_chain_start',
        name: 'review_outline',
        parentIds: ['run-root'],
        runId: 'run-review',
        sequence: 2,
        type: 'node.started',
        value: { outline: ['Introduction'] },
      }),
      {
        type: 'run.interrupted',
        eventId: 'event-3',
        sequence: 3,
        interrupts: [],
        nodeId: 'review_outline',
      },
      {
        type: 'run.started',
        eventId: 'event-4',
        sequence: 4,
        runId: 'run-resumed',
        threadId: 'thread-1',
      },
      {
        type: 'run.completed',
        eventId: 'event-5',
        sequence: 5,
      },
    ];

    expect(buildTraceTurns(events, 'course-workflow')[0]?.spans[0]).toMatchObject({
      id: 'run-review',
      status: 'interrupted',
    });
  });
});
