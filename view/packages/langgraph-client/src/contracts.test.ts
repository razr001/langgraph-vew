import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  parseAssistant,
  parseGraphSchema,
  parseGraphTopology,
  parseRuntimeInfo,
  parseThread,
  parseThreadState,
} from './contracts.js';

const fixtures = JSON.parse(
  readFileSync(
    new URL('../../../tests/fixtures/langgraph-contracts.json', import.meta.url),
    'utf8',
  ),
) as Record<string, Record<string, unknown>>;

describe('LangGraph contract parsing', () => {
  it.each(['python', 'javascript'])('normalizes the %s runtime variant', (variant) => {
    const result = parseRuntimeInfo(fixtures[variant]?.runtimeInfo);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.serverVersion).toBe('0.11.2');
      expect(result.value.hostKind).toBe('self-hosted');
    }
  });

  it('accepts the context-based runtime info returned by current LangGraph JS servers', () => {
    expect(
      parseRuntimeInfo({
        version: '1.4.3',
        langgraph_js_version: '1.4.8',
        context: 'js',
        flags: { assistants: true },
      }),
    ).toEqual({
      ok: true,
      value: {
        serverVersion: '1.4.3',
        langGraphPythonVersion: undefined,
        langGraphJavaScriptVersion: '1.4.8',
        hostKind: 'js',
        flags: { assistants: true },
      },
    });
  });

  it('normalizes assistants, graph topology, schemas, and thread state', () => {
    const fixture = fixtures.python ?? {};

    expect(parseAssistant(fixture.assistant)).toMatchObject({
      ok: true,
      value: { graphId: 'weather_agent', name: 'Weather agent' },
    });
    expect(parseGraphTopology(fixture.graph)).toMatchObject({
      ok: true,
      value: {
        nodes: [{ id: '__start__' }, { id: 'agent' }, { id: '__end__' }],
        edges: [
          { source: '__start__', target: 'agent', isConditional: false },
          { source: 'agent', target: '__end__', isConditional: true },
        ],
      },
    });
    expect(parseGraphSchema(fixture.graphSchema)).toMatchObject({
      ok: true,
      value: { graphId: 'weather_agent' },
    });
    expect(parseThreadState(fixture.threadState)).toMatchObject({
      ok: true,
      value: {
        nextNodeIds: ['agent'],
        checkpoint: { checkpointId: 'checkpoint-python' },
      },
    });
  });

  it('uses conservative defaults for optional upstream fields', () => {
    const fixture = fixtures.javascript ?? {};

    expect(parseAssistant(fixture.assistant)).toMatchObject({
      ok: true,
      value: { name: 'support_graph', description: undefined },
    });
    expect(parseGraphTopology(fixture.graph)).toMatchObject({
      ok: true,
      value: {
        nodes: [{ id: 'router', type: undefined, name: 'router' }],
        edges: [],
      },
    });
  });

  it('normalizes searchable thread summaries', () => {
    expect(
      parseThread({
        thread_id: 'thread-1',
        created_at: '2026-07-29T08:00:00Z',
        updated_at: '2026-07-29T09:00:00Z',
        metadata: { graph_id: 'weather_agent' },
        status: 'interrupted',
      }),
    ).toEqual({
      ok: true,
      value: {
        threadId: 'thread-1',
        createdAt: '2026-07-29T08:00:00Z',
        updatedAt: '2026-07-29T09:00:00Z',
        metadata: { graph_id: 'weather_agent' },
        status: 'interrupted',
      },
    });
    expect(parseThread({ thread_id: '', status: 'unknown' }).ok).toBe(false);
  });

  it('accepts nullable optional schemas returned by LangGraph CLI', () => {
    const result = parseGraphSchema({
      graph_id: 'weather_agent',
      input_schema: {
        type: 'object',
        properties: { messages: { type: 'array' } },
      },
      output_schema: null,
      state_schema: { type: 'object' },
      config_schema: {},
      context_schema: null,
    });

    expect(result).toEqual({
      ok: true,
      value: {
        graphId: 'weather_agent',
        input: {
          type: 'object',
          properties: { messages: { type: 'array' } },
        },
        output: undefined,
        state: { type: 'object' },
        config: {},
        context: undefined,
      },
    });
  });

  it('preserves available checkpoint ancestry and optional task data', () => {
    const fixture = fixtures.python?.threadState as Record<string, unknown>;
    const result = parseThreadState({
      ...fixture,
      tasks: [
        {
          id: 'task-1',
          name: 'review',
          interrupts: [
            {
              id: 'interrupt-1',
              value: { question: 'Approve?' },
              resumable: true,
              ns: ['review:task-1'],
              when: 'during',
            },
          ],
        },
      ],
      parent_checkpoint: {
        thread_id: '22222222-2222-4222-8222-222222222222',
        checkpoint_id: 'checkpoint-parent',
      },
      interrupts: [{ id: 'interrupt-root', value: 'approval-required' }],
    });

    expect(result).toMatchObject({
      ok: true,
      value: {
        checkpoint: { checkpointId: 'checkpoint-python' },
        tasks: [
          {
            taskId: 'task-1',
            nodeName: 'review',
            interrupts: [
              {
                interruptId: 'interrupt-1',
                value: { question: 'Approve?' },
                resumable: true,
                namespace: ['review:task-1'],
                when: 'during',
              },
            ],
          },
        ],
        parentCheckpoint: { checkpointId: 'checkpoint-parent' },
        interrupts: [{ interruptId: 'interrupt-root', value: 'approval-required' }],
      },
    });
  });

  it('accepts nullable task fields returned by completed LangGraph runs', () => {
    const fixture = fixtures.python?.threadState as Record<string, unknown>;
    const result = parseThreadState({
      ...fixture,
      tasks: [
        {
          id: 'task-1',
          name: 'agent',
          error: null,
          interrupts: [],
          checkpoint: null,
          state: null,
          result: { messages: [{ type: 'ai', content: 'Weather response' }] },
        },
      ],
    });

    expect(result).toMatchObject({
      ok: true,
      value: {
        tasks: [
          {
            taskId: 'task-1',
            nodeName: 'agent',
            error: undefined,
            checkpoint: undefined,
            state: null,
            result: { messages: [{ type: 'ai', content: 'Weather response' }] },
          },
        ],
      },
    });
  });

  it('accepts nullable checkpoint maps returned for interrupted LangGraph runs', () => {
    const fixture = fixtures.python?.threadState as Record<string, unknown>;
    const result = parseThreadState({
      ...fixture,
      next: ['review_outline'],
      checkpoint: {
        thread_id: 'thread-interrupted',
        checkpoint_id: 'checkpoint-interrupted',
        checkpoint_ns: '',
        checkpoint_map: null,
      },
      parent_checkpoint: {
        thread_id: 'thread-interrupted',
        checkpoint_id: 'checkpoint-parent',
        checkpoint_ns: '',
        checkpoint_map: null,
      },
      tasks: [
        {
          id: 'task-review',
          name: 'review_outline',
          error: null,
          interrupts: [
            {
              id: 'interrupt-review',
              value: { reviewType: 'outline' },
            },
          ],
          checkpoint: null,
          state: null,
        },
      ],
    });

    expect(result).toMatchObject({
      ok: true,
      value: {
        nextNodeIds: ['review_outline'],
        checkpoint: {
          checkpointId: 'checkpoint-interrupted',
          map: undefined,
        },
        parentCheckpoint: {
          checkpointId: 'checkpoint-parent',
          map: undefined,
        },
        tasks: [
          {
            nodeName: 'review_outline',
            interrupts: [
              {
                interruptId: 'interrupt-review',
                value: { reviewType: 'outline' },
              },
            ],
          },
        ],
      },
    });
  });

  it('returns a stable sanitized diagnostic for malformed upstream data', () => {
    const result = parseGraphTopology({
      nodes: [{ id: 42 }],
      edges: [{ source: 'start' }],
      apiKey: 'must-not-leak',
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'UPSTREAM_CONTRACT_INVALID',
        subject: 'graph-topology',
        issues: [
          { path: ['nodes', '0', 'id'], code: 'invalid_type' },
          { path: ['edges', '0', 'target'], code: 'invalid_type' },
        ],
      },
    });
    expect(JSON.stringify(result)).not.toContain('must-not-leak');
  });
});
