import type { CheckpointService, ThreadService } from '@langgraph-view/api-core';
import { afterEach, describe, expect, it } from 'vitest';

import { GET as getCheckpoints } from '@/app/api/connections/[connectionId]/threads/[threadId]/checkpoints/route';
import { POST as postCheckpointState } from '@/app/api/connections/[connectionId]/threads/[threadId]/checkpoints/[checkpointId]/state/route';
import { POST as postFork } from '@/app/api/connections/[connectionId]/threads/[threadId]/fork/route';
import { GET as getThreadState } from '@/app/api/connections/[connectionId]/threads/[threadId]/state/route';
import { GET as getThreads } from '@/app/api/connections/[connectionId]/threads/route';
import { setServicesForTesting } from '@/lib/server/container';

import { ctx, jsonBody, req } from './helpers';

afterEach(() => {
  setServicesForTesting();
});

function checkpointServiceWith(update: CheckpointService['update']): CheckpointService {
  return {
    list: () =>
      Promise.resolve({ ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } }),
    update,
    fork: () =>
      Promise.resolve({ ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } }),
  };
}

describe('thread routes', () => {
  it('rejects a thread list without a graphId with 422', async () => {
    setServicesForTesting({});
    const response = await getThreads(
      req('/api/connections/c1/threads'),
      ctx({ connectionId: 'c1' }),
    );
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: { code: 'THREAD_QUERY_INVALID', recoverable: true },
    });
  });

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
    setServicesForTesting({ threadService });

    const list = await getThreads(
      req('/api/connections/c1/threads?graphId=weather_agent'),
      ctx({ connectionId: 'c1' }),
    );
    const state = await getThreadState(
      req('/api/connections/c1/threads/thread-1/state'),
      ctx({ connectionId: 'c1', threadId: 'thread-1' }),
    );

    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({ data: [{ threadId: 'thread-1' }] });
    expect(state.status).toBe(200);
    expect(await state.json()).toMatchObject({
      data: { checkpoint: { checkpointId: 'cp-1' } },
    });
  });
});

describe('checkpoint list route', () => {
  it('maps connection-not-found to 404', async () => {
    setServicesForTesting({
      checkpointService: checkpointServiceWith(() =>
        Promise.resolve({ ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } }),
      ),
    });
    const response = await getCheckpoints(
      req('/api/connections/c1/threads/thread-1/checkpoints'),
      ctx({ connectionId: 'c1', threadId: 'thread-1' }),
    );
    expect(response.status).toBe(404);
  });
});

describe('checkpoint state route', () => {
  it('maps capability-not-supported to 409', async () => {
    setServicesForTesting({
      checkpointService: checkpointServiceWith(() =>
        Promise.resolve({
          ok: false,
          error: { code: 'CAPABILITY_NOT_SUPPORTED', recoverable: true },
        }),
      ),
    });
    const response = await postCheckpointState(
      req(
        '/api/connections/c1/threads/thread-1/checkpoints/cp-1/state',
        jsonBody({ values: { ok: true } }),
      ),
      ctx({ connectionId: 'c1', threadId: 'thread-1', checkpointId: 'cp-1' }),
    );
    expect(response.status).toBe(409);
  });

  it('maps state-input-invalid to 422', async () => {
    setServicesForTesting({
      checkpointService: checkpointServiceWith(() =>
        Promise.resolve({ ok: false, error: { code: 'STATE_INPUT_INVALID', recoverable: true } }),
      ),
    });
    const response = await postCheckpointState(
      req(
        '/api/connections/c1/threads/thread-1/checkpoints/cp-1/state',
        jsonBody({ values: { ok: true } }),
      ),
      ctx({ connectionId: 'c1', threadId: 'thread-1', checkpointId: 'cp-1' }),
    );
    expect(response.status).toBe(422);
  });

  it('returns the next checkpoint on success', async () => {
    setServicesForTesting({
      checkpointService: checkpointServiceWith(() =>
        Promise.resolve({ ok: true, value: { checkpointId: 'cp-2', threadId: 'thread-1' } }),
      ),
    });
    const response = await postCheckpointState(
      req(
        '/api/connections/c1/threads/thread-1/checkpoints/cp-1/state',
        jsonBody({ values: { ok: true } }),
      ),
      ctx({ connectionId: 'c1', threadId: 'thread-1', checkpointId: 'cp-1' }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { checkpointId: 'cp-2', threadId: 'thread-1' },
    });
  });
});

describe('fork route', () => {
  it('returns a created fork on success', async () => {
    setServicesForTesting({
      checkpointService: {
        list: () =>
          Promise.resolve({
            ok: false,
            error: { code: 'CONNECTION_NOT_FOUND', recoverable: true },
          }),
        update: () =>
          Promise.resolve({
            ok: false,
            error: { code: 'CONNECTION_NOT_FOUND', recoverable: true },
          }),
        fork: () =>
          Promise.resolve({
            ok: true,
            value: { sourceThreadId: 'thread-1', threadId: 'thread-2' },
          }),
      },
    });
    const response = await postFork(
      req('/api/connections/c1/threads/thread-1/fork', { method: 'POST' }),
      ctx({ connectionId: 'c1', threadId: 'thread-1' }),
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      data: { sourceThreadId: 'thread-1', threadId: 'thread-2' },
    });
  });

  it('maps capability-not-supported to 409', async () => {
    setServicesForTesting({
      checkpointService: {
        list: () =>
          Promise.resolve({
            ok: false,
            error: { code: 'CONNECTION_NOT_FOUND', recoverable: true },
          }),
        update: () =>
          Promise.resolve({
            ok: false,
            error: { code: 'CONNECTION_NOT_FOUND', recoverable: true },
          }),
        fork: () =>
          Promise.resolve({
            ok: false,
            error: { code: 'CAPABILITY_NOT_SUPPORTED', recoverable: true },
          }),
      },
    });
    const response = await postFork(
      req('/api/connections/c1/threads/thread-1/fork', { method: 'POST' }),
      ctx({ connectionId: 'c1', threadId: 'thread-1' }),
    );
    expect(response.status).toBe(409);
  });
});
