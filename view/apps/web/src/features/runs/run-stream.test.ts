import { describe, expect, it } from 'vitest';

import { createRunEventMapper, parseSseFrames } from './run-stream.js';

describe('run stream adapter', () => {
  it('continues event sequences from the active debugger cursor', () => {
    const mapper = createRunEventMapper('thread-1', 7);

    expect(
      mapper.map({
        event: 'metadata',
        data: { run_id: 'run-resumed' },
      }),
    ).toMatchObject({ sequence: 8, type: 'run.started' });
  });

  it('parses fragmented SSE frames without losing the trailing buffer', () => {
    const parsed = parseSseFrames(
      'event: metadata\ndata: {"run_id":"r1"}\n\nevent: events\ndata: {"event":"on_chain_start"',
    );

    expect(parsed.frames).toEqual([{ event: 'metadata', data: { run_id: 'r1' } }]);
    expect(parsed.remainder).toContain('on_chain_start');
  });

  it('maps LangChain lifecycle events to ordered debugger events', () => {
    const mapper = createRunEventMapper('thread-1');

    expect(mapper.map({ event: 'metadata', data: { run_id: 'run-1' } })).toMatchObject({
      type: 'run.started',
      sequence: 1,
    });
    expect(
      mapper.map({
        event: 'events',
        data: { event: 'on_chain_start', name: 'agent' },
      }),
    ).toMatchObject({ type: 'node.started', nodeId: 'agent', sequence: 2 });
    expect(
      mapper.map({
        event: 'events',
        data: { event: 'on_chain_end', name: 'agent' },
      }),
    ).toMatchObject({ type: 'node.completed', nodeId: 'agent', sequence: 3 });
  });

  it.each([
    ['on_chat_model_start', 'ChatOpenAI', 'node.started'],
    ['on_chat_model_end', 'ChatOpenAI', 'node.completed'],
    ['on_tool_start', 'search', 'node.started'],
    ['on_tool_end', 'search', 'node.completed'],
  ] as const)('maps %s lifecycle events into traceable spans', (lifecycle, name, type) => {
    const mapper = createRunEventMapper('thread-1');

    expect(
      mapper.map({
        event: 'events',
        data: {
          event: lifecycle,
          name,
          run_id: `${name}-run`,
          parent_ids: ['root-run'],
          data: {},
        },
      }),
    ).toMatchObject({ type, nodeId: name, payload: { run_id: `${name}-run` } });
  });

  it('ignores unsupported chunks and maps stream errors recoverably', () => {
    const mapper = createRunEventMapper('thread-1');

    expect(mapper.map({ event: 'updates', data: { agent: { answer: 'ok' } } })).toBeUndefined();
    expect(
      mapper.map({
        event: 'error',
        data: { error: 'MODEL_ERROR', message: 'provider failed' },
      }),
    ).toMatchObject({ type: 'run.failed', code: 'MODEL_ERROR' });
  });

  it('preserves the latest ordinary update on the completed run event', () => {
    const mapper = createRunEventMapper('thread-1');
    const update = {
      agent: {
        messages: [{ type: 'ai', content: 'The weather in San Francisco is foggy.' }],
      },
    };

    expect(mapper.map({ event: 'updates', data: update })).toBeUndefined();

    expect(mapper.map({ event: 'end', data: null })).toMatchObject({
      type: 'run.completed',
      payload: update,
    });
  });

  it('preserves the latest ordinary update when the stream closes without an end frame', () => {
    const mapper = createRunEventMapper('thread-1');
    const update = {
      agent: {
        messages: [{ type: 'ai', content: 'Fallback response' }],
      },
    };

    mapper.map({ event: 'updates', data: update });

    expect(mapper.complete()).toMatchObject({
      type: 'run.completed',
      payload: update,
    });
  });

  it('maps a checkpoint breakpoint pause (empty __interrupt__) to run.interrupted', () => {
    const mapper = createRunEventMapper('thread-1');
    mapper.map({ event: 'metadata', data: { run_id: 'run-1' } });

    expect(mapper.map({ event: 'updates', data: { __interrupt__: [] } })).toMatchObject({
      type: 'run.interrupted',
      interrupts: [],
      sequence: 2,
    });
  });

  it('maps every protocol interrupt without treating its ID as a checkpoint', () => {
    const mapper = createRunEventMapper('thread-1');
    mapper.map({ event: 'events', data: { event: 'on_chain_start', name: 'agent' } });
    expect(
      mapper.map({
        event: 'updates',
        data: {
          __interrupt__: [
            {
              id: 'interrupt-a',
              value: { question: 'Approve A?' },
              resumable: true,
              ns: ['agent:a'],
            },
            { id: 'interrupt-b', value: 'Approve B?' },
          ],
        },
      }),
    ).toMatchObject({
      type: 'run.interrupted',
      nodeId: 'agent',
      interrupts: [
        {
          interruptId: 'interrupt-a',
          value: { question: 'Approve A?' },
          resumable: true,
          namespace: ['agent:a'],
          nodeId: 'agent',
        },
        {
          interruptId: 'interrupt-b',
          value: 'Approve B?',
          namespace: [],
          nodeId: 'agent',
        },
      ],
    });
  });

  it('deduplicates replayed SSE IDs before assigning debugger sequence numbers', () => {
    const mapper = createRunEventMapper('thread-1');
    const metadata = { id: '1', event: 'metadata', data: { run_id: 'run-1' } };

    expect(mapper.map(metadata)).toMatchObject({ sequence: 1 });
    expect(mapper.map(metadata)).toBeUndefined();
    expect(
      mapper.map({
        id: '2',
        event: 'events',
        data: { event: 'on_chain_start', name: 'agent' },
      }),
    ).toMatchObject({ sequence: 2 });
  });

  it('does not dedup a checkpoint interrupt sharing an SSE id with its node update', () => {
    const mapper = createRunEventMapper('thread-1');
    mapper.map({ id: '1', event: 'metadata', data: { run_id: 'run-1' } });

    // On a checkpoint resume / interrupt_after stream the node update and the
    // pause frame share the same SSE id (the step id). The update is buffered
    // silently; the empty __interrupt__ must still emit run.interrupted.
    expect(
      mapper.map({ id: '2', event: 'updates', data: { agent: { answer: 'ok' } } }),
    ).toBeUndefined();
    expect(mapper.map({ id: '2', event: 'updates', data: { __interrupt__: [] } })).toMatchObject({
      type: 'run.interrupted',
      interrupts: [],
      sequence: 2,
    });
  });

  it('namespaces repeated SSE IDs by run', () => {
    const initial = createRunEventMapper('thread-1');
    const resumed = createRunEventMapper('thread-1', 1);

    const initialEvent = initial.map({
      id: '1',
      event: 'metadata',
      data: { run_id: 'run-initial' },
    });
    const resumedEvent = resumed.map({
      id: '1',
      event: 'metadata',
      data: { run_id: 'run-resumed' },
    });

    expect(initialEvent?.eventId).not.toBe(resumedEvent?.eventId);
  });
});
