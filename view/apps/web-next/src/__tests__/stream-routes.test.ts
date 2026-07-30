import type {
  InterruptService,
  RunService,
  StartRunResult,
  Telemetry,
} from '@langgraph-view/api-core';
import { afterEach, describe, expect, it } from 'vitest';

import { POST as postCheckpointRunStream } from '@/app/api/connections/[connectionId]/checkpoint-runs/stream/route';
import { POST as postInterruptResume } from '@/app/api/connections/[connectionId]/threads/[threadId]/interrupts/resume/stream/route';
import { POST as postCancel } from '@/app/api/connections/[connectionId]/threads/[threadId]/runs/[runId]/cancel/route';
import { GET as getRunStream } from '@/app/api/connections/[connectionId]/threads/[threadId]/runs/[runId]/stream/route';
import { POST as postRunStream } from '@/app/api/connections/[connectionId]/runs/stream/route';
import { setServicesForTesting } from '@/lib/server/container';

import { ctx, jsonBody, req } from './helpers';

afterEach(() => {
  setServicesForTesting();
});

const upstreamUnavailable: StartRunResult = {
  ok: false,
  error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
};

describe('run stream route', () => {
  it('relays upstream SSE and exposes only the thread identifier', async () => {
    const runService: RunService = {
      start: () =>
        Promise.resolve({
          ok: true,
          value: {
            threadId: 'thread-1',
            response: new Response('event: values\ndata: {"answer":"ok"}\n\n', {
              headers: { 'content-type': 'text/event-stream' },
            }),
          },
        }),
      resume: () => Promise.resolve(upstreamUnavailable),
      cancel: () => Promise.resolve({ ok: true, value: undefined }),
      fromCheckpoint: () => Promise.resolve(upstreamUnavailable),
    };
    setServicesForTesting({ runService });

    const response = await postRunStream(
      req(
        '/api/connections/c1/runs/stream',
        jsonBody({ assistantId: 'agent', input: { message: 'hello' } }),
      ),
      ctx({ connectionId: 'c1' }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('x-thread-id')).toBe('thread-1');
    expect(await response.text()).toContain('event: values');
  });

  it('maps run-input-invalid to 422', async () => {
    const runService: RunService = {
      start: () =>
        Promise.resolve({ ok: false, error: { code: 'RUN_INPUT_INVALID', recoverable: true } }),
      resume: () => Promise.resolve(upstreamUnavailable),
      cancel: () => Promise.resolve({ ok: true, value: undefined }),
      fromCheckpoint: () => Promise.resolve(upstreamUnavailable),
    };
    setServicesForTesting({ runService });

    const response = await postRunStream(
      req('/api/connections/c1/runs/stream', jsonBody({ assistantId: 'agent', input: {} })),
      ctx({ connectionId: 'c1' }),
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: { code: 'RUN_INPUT_INVALID', recoverable: true },
    });
  });

  it('maps connection-not-found to 404', async () => {
    const runService: RunService = {
      start: () =>
        Promise.resolve({ ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } }),
      resume: () => Promise.resolve(upstreamUnavailable),
      cancel: () => Promise.resolve({ ok: true, value: undefined }),
      fromCheckpoint: () => Promise.resolve(upstreamUnavailable),
    };
    setServicesForTesting({ runService });

    const response = await postRunStream(
      req('/api/connections/c1/runs/stream', jsonBody({ assistantId: 'agent', input: {} })),
      ctx({ connectionId: 'c1' }),
    );

    expect(response.status).toBe(404);
  });
});

describe('checkpoint run stream route', () => {
  it('maps run-input-invalid to 422', async () => {
    const runService: RunService = {
      start: () => Promise.resolve(upstreamUnavailable),
      resume: () => Promise.resolve(upstreamUnavailable),
      cancel: () => Promise.resolve({ ok: true, value: undefined }),
      fromCheckpoint: () =>
        Promise.resolve({ ok: false, error: { code: 'RUN_INPUT_INVALID', recoverable: true } }),
    };
    setServicesForTesting({ runService });

    const response = await postCheckpointRunStream(
      req(
        '/api/connections/c1/checkpoint-runs/stream',
        jsonBody({ assistantId: 'agent', threadId: 'thread-1', checkpointId: 'cp-1' }),
      ),
      ctx({ connectionId: 'c1' }),
    );

    expect(response.status).toBe(422);
  });
});

describe('interrupt resume stream route', () => {
  it('relays a resumed interrupt stream', async () => {
    const interruptService: InterruptService = {
      resume: () =>
        Promise.resolve({
          ok: true,
          value: {
            threadId: 'thread-1',
            response: new Response('event: end\ndata: null\n\n', {
              headers: { 'content-type': 'text/event-stream' },
            }),
          },
        }),
    };
    setServicesForTesting({ interruptService });

    const response = await postInterruptResume(
      req(
        '/api/connections/c1/threads/thread-1/interrupts/resume/stream',
        jsonBody({
          assistantId: 'agent',
          checkpointId: 'cp-1',
          idempotencyKey: '11111111-1111-4111-8111-111111111111',
          values: [{ value: true }],
        }),
      ),
      ctx({ connectionId: 'c1', threadId: 'thread-1' }),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('event: end');
  });

  it('maps stale interrupt resumptions to a 409 conflict response', async () => {
    const interruptService: InterruptService = {
      resume: () =>
        Promise.resolve({ ok: false, error: { code: 'INTERRUPT_STALE', recoverable: true } }),
    };
    setServicesForTesting({ interruptService });

    const response = await postInterruptResume(
      req('/api/connections/c1/threads/thread-1/interrupts/resume/stream', jsonBody({})),
      ctx({ connectionId: 'c1', threadId: 'thread-1' }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: 'INTERRUPT_STALE', recoverable: true },
    });
  });
});

describe('run cancel route', () => {
  it('returns a null data payload on success', async () => {
    const runService: RunService = {
      start: () => Promise.resolve(upstreamUnavailable),
      resume: () => Promise.resolve(upstreamUnavailable),
      cancel: () => Promise.resolve({ ok: true, value: undefined }),
      fromCheckpoint: () => Promise.resolve(upstreamUnavailable),
    };
    setServicesForTesting({ runService });

    const response = await postCancel(
      req('/api/connections/c1/threads/thread-1/runs/run-1/cancel', { method: 'POST' }),
      ctx({ connectionId: 'c1', threadId: 'thread-1', runId: 'run-1' }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: null });
  });

  it('maps connection-not-found to 404', async () => {
    const runService: RunService = {
      start: () => Promise.resolve(upstreamUnavailable),
      resume: () => Promise.resolve(upstreamUnavailable),
      cancel: () =>
        Promise.resolve({ ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } }),
      fromCheckpoint: () => Promise.resolve(upstreamUnavailable),
    };
    setServicesForTesting({ runService });

    const response = await postCancel(
      req('/api/connections/c1/threads/thread-1/runs/run-1/cancel', { method: 'POST' }),
      ctx({ connectionId: 'c1', threadId: 'thread-1', runId: 'run-1' }),
    );

    expect(response.status).toBe(404);
  });
});

describe('run reconnect stream route', () => {
  it('relays the resumed stream and records a reconnect metric', async () => {
    const events: { name: string }[] = [];
    const telemetry: Telemetry = {
      record: (name) => {
        events.push({ name });
      },
      snapshot: () => [],
    };
    const runService: RunService = {
      start: () => Promise.resolve(upstreamUnavailable),
      resume: () =>
        Promise.resolve({
          ok: true,
          value: {
            threadId: 'thread-1',
            response: new Response('event: end\ndata: null\n\n', {
              headers: { 'content-type': 'text/event-stream' },
            }),
          },
        }),
      cancel: () => Promise.resolve({ ok: true, value: undefined }),
      fromCheckpoint: () => Promise.resolve(upstreamUnavailable),
    };
    setServicesForTesting({ telemetry, runService });

    const response = await getRunStream(
      req('/api/connections/c1/threads/thread-1/runs/run-1/stream'),
      ctx({ connectionId: 'c1', threadId: 'thread-1', runId: 'run-1' }),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('event: end');
    expect(events.map((event) => event.name)).toContain('stream.reconnected');
  });
});
