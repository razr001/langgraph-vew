// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { createI18n } from '@langgraph-view/i18n';
import { cleanup, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it } from 'vitest';

import { buildHistoricalCheckpointEvents } from '../threads/historical-checkpoint-events.js';
import { buildInteractionTurns, InteractionTrace } from './interaction-trace.js';

afterEach(cleanup);

function event(
  type: DebuggerEvent['type'],
  sequence: number,
  fields: Record<string, unknown> = {},
): DebuggerEvent {
  return {
    type,
    eventId: `event-${String(sequence)}`,
    sequence,
    ...fields,
  } as DebuggerEvent;
}

const weatherEvents: readonly DebuggerEvent[] = [
  event('run.started', 1, { runId: 'run-1', threadId: 'thread-1' }),
  event('node.started', 2, {
    nodeId: '__start__',
    payload: {
      event: 'on_chain_start',
      data: {
        input: {
          messages: [{ type: 'human', content: 'what is the weather in sf' }],
        },
      },
    },
  }),
  event('node.completed', 3, {
    nodeId: 'agent',
    payload: {
      data: {
        output: {
          messages: [
            {
              type: 'ai',
              content: '',
              tool_calls: [{ id: 'call-1', name: 'search', args: { query: 'sf weather' } }],
            },
          ],
        },
      },
    },
  }),
  event('node.completed', 4, {
    nodeId: 'tools',
    payload: {
      data: {
        output: {
          messages: [
            {
              type: 'tool',
              name: 'search',
              content: "It's 60 degrees and foggy.",
              tool_call_id: 'call-1',
            },
          ],
        },
      },
    },
  }),
  event('node.completed', 5, {
    nodeId: 'agent',
    payload: {
      data: {
        output: {
          messages: [
            {
              type: 'ai',
              content: 'The current weather in San Francisco is 60°F and foggy.',
            },
          ],
        },
      },
    },
  }),
  event('run.completed', 6),
];

describe('interaction trace', () => {
  it('normalizes one run into the official human-agent-tool-agent sequence', () => {
    expect(buildInteractionTurns(weatherEvents)).toEqual([
      {
        number: 1,
        runId: 'run-1',
        steps: [
          {
            id: 'event-2:human',
            eventId: 'event-2',
            nodeId: '__start__',
            role: 'human',
            content: 'what is the weather in sf',
          },
          {
            id: 'event-3:ai',
            eventId: 'event-3',
            nodeId: 'agent',
            role: 'ai',
            content: undefined,
            toolCalls: [{ name: 'search', args: { query: 'sf weather' } }],
          },
          {
            id: 'event-4:tool',
            eventId: 'event-4',
            nodeId: 'tools',
            role: 'tool',
            content: "It's 60 degrees and foggy.",
            toolName: 'search',
          },
          {
            id: 'event-5:ai',
            eventId: 'event-5',
            nodeId: 'agent',
            role: 'ai',
            content: 'The current weather in San Francisco is 60°F and foggy.',
            toolCalls: [],
          },
        ],
      },
    ]);
  });

  it('groups consecutive runs into separate turns', () => {
    const turns = buildInteractionTurns([
      ...weatherEvents,
      event('run.started', 7, { runId: 'run-2', threadId: 'thread-1' }),
      event('node.started', 8, {
        nodeId: '__start__',
        payload: {
          data: {
            input: { messages: [{ role: 'user', content: 'and tomorrow?' }] },
          },
        },
      }),
    ]);

    expect(turns).toHaveLength(2);
    expect(turns[1]).toMatchObject({
      number: 2,
      runId: 'run-2',
      steps: [{ role: 'human', content: 'and tomorrow?' }],
    });
  });

  it('keeps a single turn across checkpoint resumes until the run completes', () => {
    const events: readonly DebuggerEvent[] = [
      event('run.started', 1, { runId: 'run-1', threadId: 'thread-1' }),
      event('node.started', 2, {
        nodeId: '__start__',
        payload: {
          event: 'on_chain_start',
          data: {
            input: {
              messages: [{ type: 'human', content: 'hi' }],
            },
          },
        },
      }),
      event('node.completed', 3, {
        nodeId: 'agent',
        payload: {
          data: {
            output: {
              messages: [{ type: 'ai', content: 'thinking' }],
            },
          },
        },
      }),
      event('run.interrupted', 4),
      event('run.started', 5, { runId: 'run-2', threadId: 'thread-1' }),
      event('node.completed', 6, {
        nodeId: 'tools',
        payload: {
          data: {
            output: {
              messages: [
                {
                  type: 'tool',
                  name: 'search',
                  content: 'result',
                },
              ],
            },
          },
        },
      }),
      event('run.interrupted', 7),
      event('run.started', 8, { runId: 'run-3', threadId: 'thread-1' }),
      event('node.completed', 9, {
        nodeId: 'agent',
        payload: {
          data: {
            output: {
              messages: [{ type: 'ai', content: 'done' }],
            },
          },
        },
      }),
      event('run.completed', 10),
    ];
    const turns = buildInteractionTurns(events);
    expect(turns).toHaveLength(1);
    expect(turns[0]?.runId).toBe('run-1');
  });

  it('bounds long sessions to the latest 50 turns', () => {
    const longSession = Array.from({ length: 60 }, (_, index) => {
      const sequence = index * 2 + 1;
      return [
        event('run.started', sequence, {
          runId: `run-${String(index + 1)}`,
          threadId: 'thread-1',
        }),
        event('node.started', sequence + 1, {
          nodeId: '__start__',
          payload: {
            data: {
              input: {
                messages: [{ type: 'human', content: `message ${String(index + 1)}` }],
              },
            },
          },
        }),
      ];
    }).flat();

    const turns = buildInteractionTurns(longSession);

    expect(turns).toHaveLength(50);
    expect(turns[0]?.runId).toBe('run-11');
    expect(turns.at(-1)?.runId).toBe('run-60');
  });

  it('renders human and final AI content while keeping tool details collapsed', () => {
    render(
      <I18nextProvider i18n={createI18n()}>
        <InteractionTrace events={weatherEvents} onSelect={() => undefined} />
      </I18nextProvider>,
    );

    expect(screen.getByText('TURN 1')).toBeInTheDocument();
    expect(screen.getByText('what is the weather in sf')).toBeVisible();
    expect(
      screen.getByText('The current weather in San Francisco is 60°F and foggy.'),
    ).toBeVisible();
    expect(screen.getByText('tools').closest('details')).not.toHaveAttribute('open');
    expect(screen.getByText('__start__').closest('details')).toHaveAttribute('open');
  });

  it('renders tool call names and arguments for ai tool-calling steps', () => {
    render(
      <I18nextProvider i18n={createI18n()}>
        <InteractionTrace events={weatherEvents} onSelect={() => undefined} />
      </I18nextProvider>,
    );

    expect(screen.getByText('search')).toBeInTheDocument();
    expect(screen.getAllByText(/sf weather/u).length).toBeGreaterThan(0);
  });

  it('shows persisted state when a historical thread has no messages', () => {
    render(
      <I18nextProvider i18n={createI18n()}>
        <InteractionTrace
          events={[]}
          historicalState={{
            outline: { title: 'Spring AI', sections: ['Introduction', 'Agents'] },
          }}
          onSelect={() => undefined}
        />
      </I18nextProvider>,
    );

    expect(screen.getByText('Persisted thread state')).toBeVisible();
    expect(screen.getByText(/Spring AI/u)).toBeVisible();
    expect(
      screen.queryByText('Send a message to see the interaction trace.'),
    ).not.toBeInTheDocument();
  });

  it('renders state graph checkpoints with the same turn and node UI as a live run', () => {
    const events = buildHistoricalCheckpointEvents('thread-1', [
      {
        checkpointId: 'checkpoint-1',
        createdAt: '2026-07-30T00:00:00Z',
        values: { courseTitle: 'React internals' },
        nextNodeIds: ['generate_outline'],
        metadata: { run_id: 'run-1', source: 'loop' },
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
        checkpointId: 'checkpoint-2',
        createdAt: '2026-07-30T00:00:01Z',
        values: {
          courseTitle: 'React internals',
          outline: { title: 'React internals' },
        },
        nextNodeIds: ['review_outline'],
        metadata: { run_id: 'run-1', source: 'loop' },
        tasks: [
          {
            taskId: 'task-review',
            nodeName: 'review_outline',
            interrupts: [{ value: 'Please review the outline', namespace: [] }],
          },
        ],
      },
    ]);

    render(
      <I18nextProvider i18n={createI18n()}>
        <InteractionTrace events={events} onSelect={() => undefined} />
      </I18nextProvider>,
    );

    expect(screen.getByText('TURN 1')).toBeVisible();
    expect(screen.getByText('generate_outline', { exact: true })).toBeVisible();
    expect(screen.getByText('review_outline', { exact: true })).toBeVisible();
    expect(screen.getAllByText(/React internals/u)).not.toHaveLength(0);
  });
});
