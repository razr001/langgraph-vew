import { describe, expect, it, vi } from 'vitest';

import { createInMemoryConnectionStore } from '../connections/connection-store';
import type { requestStream as UpstreamRequestStream } from '../connections/upstream-transport';
import { createTelemetry } from '../observability/telemetry';
import { createInterruptService } from './interrupt-service';

function createStore() {
  const store = createInMemoryConnectionStore();
  store.save(
    {
      summary: {
        id: 'connection-1',
        name: 'Local',
        kind: 'local',
        baseUrl: 'http://127.0.0.1:2024',
        runtime: { serverVersion: '1', hostKind: 'local', flags: {} },
        capabilities: { resume: { supported: true, evidence: [] } } as never,
      },
      credential: 'server-secret',
      source: { kind: 'local', url: 'http://127.0.0.1:2024' },
    },
    'client-1',
  );
  return store;
}

function threadState(interrupts: readonly Record<string, unknown>[]) {
  return {
    values: { outline: ['Introduction'] },
    next: ['review_outline'],
    tasks: [{ id: 'task-1', name: 'review_outline', interrupts }],
    checkpoint: {
      thread_id: 'thread-1',
      checkpoint_ns: '',
      checkpoint_id: 'checkpoint-1',
      checkpoint_map: {},
    },
    metadata: {},
    created_at: '2026-07-29T00:00:00Z',
  };
}

describe('InterruptService', () => {
  it('forwards one generic value through command.resume', async () => {
    const requestStream = vi.fn<typeof UpstreamRequestStream>().mockResolvedValue(
      new Response('event: end\ndata: null\n\n', {
        headers: { 'content-type': 'text/event-stream' },
      }),
    );
    const service = createInterruptService({
      connectionStore: createStore(),
      requestJson: vi
        .fn()
        .mockResolvedValue(
          threadState([{ id: 'interrupt-1', value: { prompt: 'Provide a value' } }]),
        ),
      requestStream,
      telemetry: createTelemetry(),
    });

    const result = await service.resume('connection-1', 'thread-1', {
      assistantId: 'course-workflow',
      checkpointId: 'checkpoint-1',
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
      values: [{ interruptId: 'interrupt-1', value: { status: 'continue' } }],
    });

    expect(result).toMatchObject({ ok: true, value: { threadId: 'thread-1' } });
    expect(requestStream).toHaveBeenCalledOnce();
    const [url, options] = requestStream.mock.calls[0] ?? [];
    expect(url).toBe('http://127.0.0.1:2024/threads/thread-1/runs/stream');
    expect(options?.body).toMatchObject({
      assistant_id: 'course-workflow',
      command: { resume: { status: 'continue' } },
      checkpoint: {
        thread_id: 'thread-1',
        checkpoint_ns: '',
        checkpoint_id: 'checkpoint-1',
        checkpoint_map: {},
      },
    });
  });

  it('carries checkpoint breakpoints and switches to updates-only stream mode', async () => {
    const requestStream = vi.fn<typeof UpstreamRequestStream>().mockResolvedValue(
      new Response('event: end\ndata: null\n\n', {
        headers: { 'content-type': 'text/event-stream' },
      }),
    );
    const service = createInterruptService({
      connectionStore: createStore(),
      requestJson: vi
        .fn()
        .mockResolvedValue(
          threadState([{ id: 'interrupt-1', value: { prompt: 'Provide a value' } }]),
        ),
      requestStream,
      telemetry: createTelemetry(),
    });

    const result = await service.resume('connection-1', 'thread-1', {
      assistantId: 'course-workflow',
      checkpointId: 'checkpoint-1',
      idempotencyKey: '33333333-3333-4333-8333-333333333333',
      values: [{ interruptId: 'interrupt-1', value: { status: 'continue' } }],
      interruptBefore: ['review_outline'],
      interruptAfter: ['generate_outline'],
    });

    expect(result).toMatchObject({ ok: true });
    expect(requestStream.mock.calls[0]?.[1]?.body).toMatchObject({
      command: { resume: { status: 'continue' } },
      interrupt_before: ['review_outline'],
      interrupt_after: ['generate_outline'],
      stream_mode: ['updates'],
    });
  });

  it('keeps events stream mode when no checkpoint breakpoints are set', async () => {
    const requestStream = vi.fn<typeof UpstreamRequestStream>().mockResolvedValue(
      new Response('event: end\ndata: null\n\n', {
        headers: { 'content-type': 'text/event-stream' },
      }),
    );
    const service = createInterruptService({
      connectionStore: createStore(),
      requestJson: vi
        .fn()
        .mockResolvedValue(
          threadState([{ id: 'interrupt-1', value: { prompt: 'Provide a value' } }]),
        ),
      requestStream,
      telemetry: createTelemetry(),
    });

    await service.resume('connection-1', 'thread-1', {
      assistantId: 'course-workflow',
      checkpointId: 'checkpoint-1',
      idempotencyKey: '44444444-4444-4444-8444-444444444444',
      values: [{ interruptId: 'interrupt-1', value: { status: 'continue' } }],
    });

    const body = requestStream.mock.calls[0]?.[1]?.body as Record<string, unknown>;
    expect(body.stream_mode).toEqual(['events', 'updates']);
    expect(body).not.toHaveProperty('interrupt_before');
    expect(body).not.toHaveProperty('interrupt_after');
  });

  it('maps simultaneous interrupt IDs to their resume values', async () => {
    const requestStream = vi
      .fn<typeof UpstreamRequestStream>()
      .mockResolvedValue(new Response('event: end\ndata: null\n\n'));
    const service = createInterruptService({
      connectionStore: createStore(),
      requestJson: vi.fn().mockResolvedValue(
        threadState([
          { id: 'interrupt-a', value: 'First?' },
          { id: 'interrupt-b', value: 'Second?' },
        ]),
      ),
      requestStream,
      telemetry: createTelemetry(),
    });

    await service.resume('connection-1', 'thread-1', {
      assistantId: 'course-workflow',
      checkpointId: 'checkpoint-1',
      idempotencyKey: '22222222-2222-4222-8222-222222222222',
      values: [
        { interruptId: 'interrupt-a', value: 'A' },
        { interruptId: 'interrupt-b', value: 'B' },
      ],
    });

    expect(requestStream.mock.calls[0]?.[1]?.body).toMatchObject({
      command: { resume: { 'interrupt-a': 'A', 'interrupt-b': 'B' } },
    });
  });

  it('rejects duplicate IDs for simultaneous interrupts', async () => {
    const requestStream = vi
      .fn<typeof UpstreamRequestStream>()
      .mockResolvedValue(new Response('event: end\ndata: null\n\n'));
    const service = createInterruptService({
      connectionStore: createStore(),
      requestJson: vi.fn().mockResolvedValue(
        threadState([
          { id: 'interrupt-a', value: 'First?' },
          { id: 'interrupt-b', value: 'Second?' },
        ]),
      ),
      requestStream,
      telemetry: createTelemetry(),
    });

    const result = await service.resume('connection-1', 'thread-1', {
      assistantId: 'course-workflow',
      checkpointId: 'checkpoint-1',
      idempotencyKey: '33333333-3333-4333-8333-333333333333',
      values: [
        { interruptId: 'interrupt-a', value: 'A' },
        { interruptId: 'interrupt-a', value: 'Duplicate A' },
      ],
    });

    expect(result).toEqual({
      ok: false,
      error: { code: 'INTERRUPT_INPUT_INVALID', recoverable: true },
    });
    expect(requestStream).not.toHaveBeenCalled();
  });
});
