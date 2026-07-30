import { describe, expect, it } from 'vitest';

import { buildApp } from './app.js';
import type { ConnectionService } from './connections/connection-service.js';
import { createInMemoryConnectionStore } from './connections/connection-store.js';
import type { RunService } from './runs/run-service.js';
import type { InterruptService } from './runs/interrupt-service.js';
import type { ThreadService } from './threads/thread-service.js';

describe('connection route', () => {
  it('maps service success to a created response without credentials', async () => {
    const service: ConnectionService = {
      create: () =>
        Promise.resolve({
          ok: true,
          value: {
            id: 'connection-1',
            name: 'Local graph',
            kind: 'local',
            baseUrl: 'http://127.0.0.1:2024',
            runtime: { serverVersion: '0.11.2', hostKind: 'self-hosted', flags: {} },
            capabilities: {
              discovery: { supported: true, evidence: [] },
              streaming: { supported: true, evidence: [] },
              interrupt: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
              stateUpdate: { supported: true, evidence: [] },
              resume: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
              replay: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
              fork: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
            },
          },
        }),
    };
    const app = buildApp({ connectionService: service });

    const response = await app.inject({
      method: 'POST',
      url: '/api/connections',
      payload: {
        name: 'Local graph',
        kind: 'local',
        url: 'http://127.0.0.1:2024',
        apiKey: 'secret-value',
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      data: { id: 'connection-1', capabilities: { discovery: { supported: true } } },
    });
    expect(response.body).not.toContain('secret-value');
    await app.close();
  });

  it('maps recoverable service failures to stable HTTP errors', async () => {
    const service: ConnectionService = {
      create: () =>
        Promise.resolve({
          ok: false,
          error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
        }),
    };
    const app = buildApp({ connectionService: service });

    const response = await app.inject({
      method: 'POST',
      url: '/api/connections',
      payload: { name: 'Graph', kind: 'remote', url: 'https://graphs.example.com' },
    });

    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({
      error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
    });
    await app.close();
  });

  it('rejects a connection handle after a newer session becomes active', async () => {
    const connectionStore = createInMemoryConnectionStore();
    const createStoredConnection = (id: string, port: number) => ({
      summary: {
        id,
        name: id,
        kind: 'local' as const,
        baseUrl: `http://127.0.0.1:${String(port)}`,
        runtime: { serverVersion: '1', hostKind: 'self-hosted' as const, flags: {} },
        capabilities: {} as never,
      },
      source: { kind: 'local' as const, url: `http://127.0.0.1:${String(port)}` },
    });
    connectionStore.save(createStoredConnection('first', 2024));
    connectionStore.save(createStoredConnection('second', 2124));
    const app = buildApp({ connectionStore });

    const response = await app.inject({
      method: 'GET',
      url: '/api/connections/first/graphs',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      error: { code: 'CONNECTION_NOT_FOUND', recoverable: true },
    });
    await app.close();
  });
});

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
      resume: () =>
        Promise.resolve({
          ok: false,
          error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
        }),
      cancel: () => Promise.resolve({ ok: true, value: undefined }),
      fromCheckpoint: () =>
        Promise.resolve({
          ok: false,
          error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
        }),
    };
    const app = buildApp({ runService });

    const response = await app.inject({
      method: 'POST',
      url: '/api/connections/connection-1/runs/stream',
      payload: { assistantId: 'agent', input: { message: 'hello' } },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['x-thread-id']).toBe('thread-1');
    expect(response.body).toContain('event: values');
    await app.close();
  });
});

describe('checkpoint resume route', () => {
  it('relays a resumed checkpoint run stream', async () => {
    const runService: RunService = {
      start: () =>
        Promise.resolve({ ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } }),
      resume: () =>
        Promise.resolve({ ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } }),
      cancel: () => Promise.resolve({ ok: true, value: undefined }),
      fromCheckpoint: () =>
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
    const app = buildApp({ runService });

    const response = await app.inject({
      method: 'POST',
      url: '/api/connections/connection-1/checkpoint-runs/stream',
      payload: {
        assistantId: 'agent',
        threadId: 'thread-1',
        checkpointId: 'cp-1',
        interruptAfter: ['tools'],
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['x-thread-id']).toBe('thread-1');
    expect(response.body).toContain('event: end');
    await app.close();
  });

  it('maps an invalid checkpoint resume to a 422 response', async () => {
    const runService: RunService = {
      start: () =>
        Promise.resolve({ ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } }),
      resume: () =>
        Promise.resolve({ ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } }),
      cancel: () => Promise.resolve({ ok: true, value: undefined }),
      fromCheckpoint: () =>
        Promise.resolve({ ok: false, error: { code: 'RUN_INPUT_INVALID', recoverable: true } }),
    };
    const app = buildApp({ runService });

    const response = await app.inject({
      method: 'POST',
      url: '/api/connections/connection-1/checkpoint-runs/stream',
      payload: { assistantId: 'agent', threadId: 'thread-1', checkpointId: 'cp-1' },
    });

    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual({
      error: { code: 'RUN_INPUT_INVALID', recoverable: true },
    });
    await app.close();
  });
});

describe('thread routes', () => {
  it('lists graph threads and returns selected thread state', async () => {
    const threadService: ThreadService = {
      list: () =>
        Promise.resolve({
          ok: true,
          value: [
            {
              threadId: 'thread-1',
              createdAt: '2026-07-29T08:00:00Z',
              updatedAt: '2026-07-29T09:00:00Z',
              metadata: { graph_id: 'weather_agent' },
              status: 'idle',
            },
          ],
        }),
      getState: () =>
        Promise.resolve({
          ok: true,
          value: {
            values: { messages: [] },
            nextNodeIds: [],
            tasks: [],
            checkpoint: { threadId: 'thread-1', checkpointId: 'cp-1' },
            metadata: {},
            createdAt: '2026-07-29T09:00:00Z',
            interrupts: [],
          },
        }),
    };
    const app = buildApp({ threadService });

    const list = await app.inject({
      method: 'GET',
      url: '/api/connections/connection-1/threads?graphId=weather_agent',
    });
    const state = await app.inject({
      method: 'GET',
      url: '/api/connections/connection-1/threads/thread-1/state',
    });

    expect(list.statusCode).toBe(200);
    expect(list.json()).toMatchObject({ data: [{ threadId: 'thread-1' }] });
    expect(state.statusCode).toBe(200);
    expect(state.json()).toMatchObject({
      data: { checkpoint: { checkpointId: 'cp-1' } },
    });
    await app.close();
  });
});

describe('interrupt routes', () => {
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
    const app = buildApp({ interruptService });

    const submitted = await app.inject({
      method: 'POST',
      url: '/api/connections/connection-1/threads/thread-1/interrupts/resume/stream',
      payload: {
        assistantId: 'agent',
        checkpointId: 'cp-1',
        idempotencyKey: '11111111-1111-4111-8111-111111111111',
        values: [{ value: true }],
      },
    });

    expect(submitted.statusCode).toBe(200);
    expect(submitted.body).toContain('event: end');
    await app.close();
  });

  it('maps stale interrupt resumptions to a stable conflict response', async () => {
    const interruptService: InterruptService = {
      resume: () =>
        Promise.resolve({
          ok: false,
          error: { code: 'INTERRUPT_STALE', recoverable: true },
        }),
    };
    const app = buildApp({ interruptService });

    const response = await app.inject({
      method: 'POST',
      url: '/api/connections/connection-1/threads/thread-1/interrupts/resume/stream',
      payload: {},
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      error: { code: 'INTERRUPT_STALE', recoverable: true },
    });
    await app.close();
  });
});

describe('workspace breakpoint route', () => {
  it('persists graph breakpoints and returns the stored map', async () => {
    const app = buildApp();

    const response = await app.inject({
      method: 'PUT',
      url: '/api/workspace/breakpoints/agent',
      payload: { agent: 'both', tools: 'after' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ data: { agent: 'both', tools: 'after' } });

    const workspace = await app.inject({ method: 'GET', url: '/api/workspace' });
    expect(workspace.json()).toMatchObject({
      data: { graphBreakpoints: { agent: { agent: 'both', tools: 'after' } } },
    });
    await app.close();
  });

  it('rejects an invalid breakpoint map with a 422 response', async () => {
    const app = buildApp();

    const response = await app.inject({
      method: 'PUT',
      url: '/api/workspace/breakpoints/agent',
      payload: { agent: 'sideways' },
    });

    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual({
      error: { code: 'WORKSPACE_INPUT_INVALID', recoverable: true },
    });
    await app.close();
  });
});
