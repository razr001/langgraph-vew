import { describe, expect, it, vi } from 'vitest';

import { createInMemoryConnectionStore } from '../connections/connection-store.js';
import { createRunService } from './run-service.js';

function createStore() {
  const store = createInMemoryConnectionStore();
  store.save({
    summary: {
      id: 'connection-1',
      name: 'Local',
      kind: 'local',
      baseUrl: 'http://127.0.0.1:2024',
      runtime: { serverVersion: '1.0.0', hostKind: 'local', flags: {} },
      capabilities: {
        discovery: { supported: true, evidence: [] },
        streaming: { supported: true, evidence: [] },
        interrupt: { supported: true, evidence: [] },
        stateUpdate: { supported: true, evidence: [] },
        resume: { supported: true, evidence: [] },
        replay: { supported: true, evidence: [] },
        fork: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
      },
    },
    credential: 'server-secret',
    source: { kind: 'local', url: 'http://127.0.0.1:2024' },
  });
  return store;
}

describe('RunService', () => {
  it('creates a thread and starts a resumable upstream event stream', async () => {
    const requestJson = vi.fn().mockResolvedValue({ thread_id: 'thread-1' });
    const response = new Response('event: metadata\ndata: {"run_id":"run-1"}\n\n', {
      headers: { 'content-type': 'text/event-stream' },
    });
    const requestStream = vi.fn(
      (
        _url: string,
        _init: {
          readonly authorization?: string | undefined;
          readonly method: 'GET' | 'POST';
          readonly body?: unknown;
          readonly lastEventId?: string | undefined;
        },
      ) => {
        void _url;
        void _init;
        return Promise.resolve(response);
      },
    );
    const service = createRunService({
      connectionStore: createStore(),
      requestJson,
      requestStream,
    });

    const result = await service.start('connection-1', {
      assistantId: 'weather_agent',
      input: { messages: [{ role: 'user', content: 'Hello' }] },
    });

    expect(result).toMatchObject({ ok: true, value: { threadId: 'thread-1' } });
    const streamCall = requestStream.mock.calls.at(0);
    if (!streamCall) throw new Error('Expected the upstream stream request');
    const [streamUrl, streamRequest] = streamCall;
    expect(streamUrl).toBe('http://127.0.0.1:2024/threads/thread-1/runs/stream');
    expect(streamRequest.authorization).toBe('Bearer server-secret');
    expect(streamRequest.body).toMatchObject({
      assistant_id: 'weather_agent',
      stream_mode: ['events', 'updates'],
      stream_resumable: true,
    });
  });

  it('resumes from a checkpoint and steps exactly one node boundary', async () => {
    const store = createStore();
    const requestStream = vi.fn(
      (
        _url: string,
        _init: {
          readonly authorization?: string | undefined;
          readonly method: 'GET' | 'POST';
          readonly body?: unknown;
          readonly lastEventId?: string | undefined;
        },
      ) => (
        void _url,
        void _init,
        Promise.resolve(
          new Response('event: values\ndata: {}\n\n', {
            headers: { 'content-type': 'text/event-stream' },
          }),
        )
      ),
    );
    const service = createRunService({
      connectionStore: store,
      requestJson: vi.fn(),
      requestStream,
    });

    const result = await service.fromCheckpoint('connection-1', {
      action: 'step',
      assistantId: 'agent',
      checkpointId: 'cp-2',
      threadId: '00000000-0000-4000-8000-000000000001',
    });

    expect(result.ok).toBe(true);
    const call = requestStream.mock.calls.at(0);
    if (!call) throw new Error('Expected checkpoint stream request');
    expect(call[0]).toContain('/threads/00000000-0000-4000-8000-000000000001/runs/stream');
    expect(call[1].body).toMatchObject({
      assistant_id: 'agent',
      checkpoint: { checkpoint_id: 'cp-2' },
      command: { resume: null },
      interrupt_after: '*',
    });
  });

  it.each([
    ['missing connection', 'missing', { assistantId: 'agent', input: {} }, 'CONNECTION_NOT_FOUND'],
    ['invalid input', 'connection-1', { assistantId: '', input: {} }, 'RUN_INPUT_INVALID'],
  ])('returns a stable recoverable diagnostic for %s', async (_name, connectionId, input, code) => {
    const service = createRunService({
      connectionStore: createStore(),
      requestJson: vi.fn(),
      requestStream: vi.fn(),
    });

    const result = await service.start(connectionId, input);

    expect(result).toEqual({ ok: false, error: { code, recoverable: true } });
  });

  it('maps malformed and failed upstream responses without exposing credentials', async () => {
    const malformed = createRunService({
      connectionStore: createStore(),
      requestJson: vi.fn().mockResolvedValue({ id: 'wrong-shape' }),
      requestStream: vi.fn(),
    });
    const unreachable = createRunService({
      connectionStore: createStore(),
      requestJson: vi.fn().mockRejectedValue(new Error('Bearer server-secret')),
      requestStream: vi.fn(),
    });

    expect(await malformed.start('connection-1', { assistantId: 'agent', input: {} })).toEqual({
      ok: false,
      error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
    });
    expect(await unreachable.start('connection-1', { assistantId: 'agent', input: {} })).toEqual({
      ok: false,
      error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
    });
  });

  it('resumes from the last event cursor and cancels without rolling back history', async () => {
    const requestJson = vi.fn().mockResolvedValue({});
    const requestStream = vi.fn(
      (
        _url: string,
        _init: {
          readonly authorization?: string | undefined;
          readonly method: 'GET' | 'POST';
          readonly body?: unknown;
          readonly lastEventId?: string | undefined;
        },
      ) => {
        void _url;
        void _init;
        return Promise.resolve(new Response('event: end\ndata: null\n\n'));
      },
    );
    const service = createRunService({
      connectionStore: createStore(),
      requestJson,
      requestStream,
    });

    const resumed = await service.resume('connection-1', 'thread-1', 'run-1', 'event-7');
    const cancelled = await service.cancel('connection-1', 'thread-1', 'run-1');

    expect(resumed.ok).toBe(true);
    expect(requestStream).toHaveBeenCalledWith(
      'http://127.0.0.1:2024/threads/thread-1/runs/run-1/stream',
      expect.objectContaining({ method: 'GET', lastEventId: 'event-7' }),
    );
    expect(requestJson).toHaveBeenCalledWith(
      'http://127.0.0.1:2024/threads/thread-1/runs/run-1/cancel?action=interrupt&wait=true',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(cancelled).toEqual({ ok: true, value: undefined });
  });
});
