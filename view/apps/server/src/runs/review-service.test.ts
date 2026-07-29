import { describe, expect, it, vi } from 'vitest';

import { createInMemoryConnectionStore } from '../connections/connection-store.js';
import { createTelemetry } from '../observability/telemetry.js';
import { createReviewService } from './review-service.js';

interface StreamRequest {
  readonly authorization?: string | undefined;
  readonly method: 'GET' | 'POST';
  readonly body?: unknown;
  readonly lastEventId?: string | undefined;
}

function createStore() {
  const store = createInMemoryConnectionStore();
  store.save({
    summary: {
      id: 'connection-1',
      name: 'Local',
      kind: 'local',
      baseUrl: 'http://127.0.0.1:2024',
      runtime: { serverVersion: '1', hostKind: 'local', flags: {} },
      capabilities: {
        resume: { supported: true, evidence: [] },
      } as never,
    },
    credential: 'server-secret',
    source: { kind: 'local', url: 'http://127.0.0.1:2024' },
  });
  return store;
}

function threadState(
  interrupts: readonly Record<string, unknown>[],
  checkpointId = 'cp-1',
): Record<string, unknown> {
  return {
    values: {},
    next: ['review'],
    tasks: [{ id: 'task-1', name: 'review', interrupts }],
    checkpoint: { checkpoint_id: checkpointId },
    metadata: {},
    created_at: '2026-07-29T00:00:00Z',
  };
}

const pythonRequest = {
  action_requests: [
    {
      name: 'execute_sql',
      arguments: { query: 'DELETE FROM records' },
      description: 'Review SQL',
    },
  ],
  review_configs: [
    {
      action_name: 'execute_sql',
      allowed_decisions: ['approve', 'edit', 'reject'],
    },
  ],
};

describe('ReviewService', () => {
  it('returns the authoritative checkpoint and normalized pending reviews', async () => {
    const service = createReviewService({
      connectionStore: createStore(),
      requestJson: vi.fn().mockResolvedValue(
        threadState([
          {
            id: 'interrupt-1',
            value: pythonRequest,
            resumable: true,
            ns: ['review:task-1'],
          },
        ]),
      ),
      requestStream: vi.fn(),
      telemetry: createTelemetry(),
    });

    await expect(service.getPending('connection-1', 'thread-1')).resolves.toMatchObject({
      ok: true,
      value: {
        checkpointId: 'cp-1',
        interrupts: [
          {
            interruptId: 'interrupt-1',
            taskId: 'task-1',
            nodeId: 'review',
            hitl: {
              actions: [
                {
                  name: 'execute_sql',
                  arguments: { query: 'DELETE FROM records' },
                  allowedDecisions: ['approve', 'edit', 'reject'],
                },
              ],
            },
          },
        ],
      },
    });
  });

  it('validates one standard decision and forwards a direct Python resume value', async () => {
    const requestStream = vi.fn().mockResolvedValue(
      new Response('event: end\ndata: null\n\n', {
        headers: { 'content-type': 'text/event-stream' },
      }),
    );
    const telemetry = createTelemetry();
    const service = createReviewService({
      connectionStore: createStore(),
      requestJson: vi
        .fn()
        .mockResolvedValue(threadState([{ id: 'interrupt-1', value: pythonRequest }])),
      requestStream,
      telemetry,
    });

    const result = await service.submit('connection-1', 'thread-1', {
      assistantId: 'agent',
      checkpointId: 'cp-1',
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
      responses: [
        {
          interruptId: 'interrupt-1',
          response: { kind: 'hitl', decisions: [{ type: 'approve' }] },
        },
      ],
    });

    expect(result).toMatchObject({ ok: true, value: { threadId: 'thread-1' } });
    expect(requestStream).toHaveBeenCalledWith(
      'http://127.0.0.1:2024/threads/thread-1/runs/stream',
      expect.objectContaining({
        authorization: 'Bearer server-secret',
        body: {
          assistant_id: 'agent',
          checkpoint: { checkpoint_id: 'cp-1' },
          command: { resume: { decisions: [{ type: 'approve' }] } },
          on_disconnect: 'cancel',
          stream_mode: ['events', 'updates'],
          stream_resumable: true,
        },
        method: 'POST',
      }),
    );
    expect(JSON.stringify(telemetry.snapshot())).not.toContain('DELETE FROM records');
  });

  it('maps simultaneous interrupt IDs and serializes camelCase edits', async () => {
    const requestStream = vi.fn((_url: string, _request: StreamRequest) => {
      void _url;
      void _request;
      return Promise.resolve(new Response('event: end\ndata: null\n\n'));
    });
    const jsRequest = {
      actionRequests: [{ name: 'write_file', args: { path: 'unsafe.txt' } }],
      reviewConfigs: [
        { actionName: 'write_file', allowedDecisions: ['approve', 'edit', 'reject'] },
      ],
    };
    const service = createReviewService({
      connectionStore: createStore(),
      requestJson: vi.fn().mockResolvedValue(
        threadState([
          { id: 'interrupt-a', value: jsRequest },
          { id: 'interrupt-b', value: { prompt: 'Provide a ticket' } },
        ]),
      ),
      requestStream,
      telemetry: createTelemetry(),
    });

    const result = await service.submit('connection-1', 'thread-1', {
      assistantId: 'agent',
      checkpointId: 'cp-1',
      idempotencyKey: '22222222-2222-4222-8222-222222222222',
      responses: [
        {
          interruptId: 'interrupt-a',
          response: {
            kind: 'hitl',
            decisions: [
              {
                type: 'edit',
                editedAction: { name: 'write_file', arguments: { path: 'safe.txt' } },
              },
            ],
          },
        },
        {
          interruptId: 'interrupt-b',
          response: { kind: 'generic', value: 'SEC-42' },
        },
      ],
    });

    expect(result.ok).toBe(true);
    expect(requestStream.mock.calls[0]?.[1].body).toMatchObject({
      command: {
        resume: {
          'interrupt-a': {
            decisions: [
              {
                type: 'edit',
                editedAction: { name: 'write_file', args: { path: 'safe.txt' } },
              },
            ],
          },
          'interrupt-b': 'SEC-42',
        },
      },
    });
  });

  it('rejects stale, disallowed, malformed, and duplicate submissions before resuming', async () => {
    const requestJson = vi
      .fn()
      .mockResolvedValue(threadState([{ id: 'interrupt-1', value: pythonRequest }], 'cp-new'));
    const requestStream = vi.fn();
    const service = createReviewService({
      connectionStore: createStore(),
      requestJson,
      requestStream,
      telemetry: createTelemetry(),
    });

    await expect(
      service.submit('connection-1', 'thread-1', {
        assistantId: 'agent',
        checkpointId: 'cp-old',
        idempotencyKey: '33333333-3333-4333-8333-333333333333',
        responses: [
          {
            interruptId: 'interrupt-1',
            response: { kind: 'hitl', decisions: [{ type: 'respond', message: 'unsafe' }] },
          },
        ],
      }),
    ).resolves.toMatchObject({ ok: false, error: { code: 'REVIEW_STALE' } });

    requestJson.mockResolvedValue(
      threadState([{ id: 'interrupt-1', value: pythonRequest }], 'cp-1'),
    );
    const invalidInput = {
      assistantId: 'agent',
      checkpointId: 'cp-1',
      idempotencyKey: '44444444-4444-4444-8444-444444444444',
      responses: [
        {
          interruptId: 'interrupt-1',
          response: { kind: 'hitl', decisions: [{ type: 'respond', message: 'unsafe' }] },
        },
      ],
    } as const;
    await expect(service.submit('connection-1', 'thread-1', invalidInput)).resolves.toMatchObject({
      ok: false,
      error: { code: 'REVIEW_INPUT_INVALID' },
    });

    const validInput = {
      ...invalidInput,
      idempotencyKey: '55555555-5555-4555-8555-555555555555',
      responses: [
        {
          interruptId: 'interrupt-1',
          response: { kind: 'hitl' as const, decisions: [{ type: 'approve' as const }] },
        },
      ],
    };
    requestStream.mockResolvedValue(new Response('event: end\ndata: null\n\n'));
    await expect(service.submit('connection-1', 'thread-1', validInput)).resolves.toMatchObject({
      ok: true,
    });
    await expect(service.submit('connection-1', 'thread-1', validInput)).resolves.toMatchObject({
      ok: false,
      error: { code: 'REVIEW_ALREADY_HANDLED' },
    });
    expect(requestStream).toHaveBeenCalledTimes(1);
  });

  it('bounds JSON and rejects missing, duplicate, or mismatched responses', async () => {
    const requestStream = vi.fn();
    const service = createReviewService({
      connectionStore: createStore(),
      requestJson: vi.fn().mockResolvedValue(
        threadState([
          { id: 'interrupt-a', value: pythonRequest },
          { id: 'interrupt-b', value: { prompt: 'Ticket?' } },
        ]),
      ),
      requestStream,
      telemetry: createTelemetry(),
    });

    await expect(
      service.submit('connection-1', 'thread-1', {
        assistantId: 'agent',
        checkpointId: 'cp-1',
        idempotencyKey: '66666666-6666-4666-8666-666666666666',
        responses: [
          {
            interruptId: 'interrupt-a',
            response: { kind: 'hitl', decisions: [{ type: 'approve' }] },
          },
          {
            interruptId: 'interrupt-a',
            response: { kind: 'generic', value: 'duplicate' },
          },
        ],
      }),
    ).resolves.toMatchObject({ ok: false, error: { code: 'REVIEW_INPUT_INVALID' } });

    await expect(
      service.submit('connection-1', 'thread-1', {
        assistantId: 'agent',
        checkpointId: 'cp-1',
        idempotencyKey: '77777777-7777-4777-8777-777777777777',
        responses: [
          {
            interruptId: 'interrupt-a',
            response: {
              kind: 'hitl',
              decisions: [{ type: 'approve' }, { type: 'approve' }],
            },
          },
        ],
      }),
    ).resolves.toMatchObject({ ok: false, error: { code: 'REVIEW_INPUT_INVALID' } });

    let deeplyNested: unknown = 'value';
    for (let depth = 0; depth < 25; depth += 1) deeplyNested = { nested: deeplyNested };
    await expect(
      service.submit('connection-1', 'thread-1', {
        assistantId: 'agent',
        checkpointId: 'cp-1',
        idempotencyKey: '88888888-8888-4888-8888-888888888888',
        responses: [
          {
            interruptId: 'interrupt-a',
            response: { kind: 'generic', value: deeplyNested },
          },
        ],
      }),
    ).resolves.toMatchObject({ ok: false, error: { code: 'REVIEW_INPUT_INVALID' } });
    expect(requestStream).not.toHaveBeenCalled();
  });
});
