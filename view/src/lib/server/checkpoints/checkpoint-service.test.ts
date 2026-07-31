import { describe, expect, it, vi } from 'vitest';

import { createInMemoryConnectionStore } from '../connections/connection-store';
import { createCheckpointService } from './checkpoint-service';

describe('CheckpointService', () => {
  it('normalizes checkpoint ancestry from thread history', async () => {
    const store = createInMemoryConnectionStore();
    store.save(
      {
        summary: {
          id: 'connection-1',
          name: 'Local',
          kind: 'local',
          baseUrl: 'http://127.0.0.1:2024',
          runtime: { serverVersion: '1', hostKind: 'local', flags: {} },
          capabilities: {} as never,
        },
        source: { kind: 'local', url: 'http://127.0.0.1:2024' },
      },
      'client-1',
    );
    const service = createCheckpointService({
      connectionStore: store,
      requestJson: vi.fn().mockResolvedValue([
        {
          values: { answer: 'ok' },
          next: ['review_outline'],
          tasks: [
            {
              id: 'task-1',
              name: 'generate_outline',
              result: { outline: 'generated' },
            },
          ],
          checkpoint: { checkpoint_id: 'cp-2' },
          parent_checkpoint: { checkpoint_id: 'cp-1' },
          metadata: { run_id: 'run-1', source: 'loop', step: 0 },
          created_at: '2026-01-02T00:00:00Z',
        },
      ]),
    });

    const result = await service.list('connection-1', 'thread-1');

    expect(result).toMatchObject({
      ok: true,
      value: [
        {
          checkpointId: 'cp-2',
          parentCheckpointId: 'cp-1',
          values: { answer: 'ok' },
          nextNodeIds: ['review_outline'],
          metadata: { run_id: 'run-1', source: 'loop', step: 0 },
          tasks: [
            {
              taskId: 'task-1',
              nodeName: 'generate_outline',
              result: { outline: 'generated' },
            },
          ],
        },
      ],
    });
  });

  it('updates state at a checkpoint and forks without mutating its history', async () => {
    const store = createInMemoryConnectionStore();
    store.save(
      {
        summary: {
          id: 'connection-1',
          name: 'Local',
          kind: 'local',
          baseUrl: 'http://127.0.0.1:2024',
          runtime: { serverVersion: '1', hostKind: 'local', flags: {} },
          capabilities: {
            stateUpdate: { supported: true, evidence: [] },
            fork: { supported: true, evidence: [] },
          } as never,
        },
        source: { kind: 'local', url: 'http://127.0.0.1:2024' },
      },
      'client-1',
    );
    const requestJson = vi
      .fn()
      .mockResolvedValueOnce({ checkpoint: { checkpoint_id: 'cp-3' } })
      .mockResolvedValueOnce({ thread_id: 'thread-copy' });
    const service = createCheckpointService({ connectionStore: store, requestJson });

    await expect(
      service.update('connection-1', 'thread-1', 'cp-2', { answer: 'edited' }),
    ).resolves.toEqual({ ok: true, value: { checkpointId: 'cp-3', threadId: 'thread-1' } });
    await expect(service.fork('connection-1', 'thread-1')).resolves.toEqual({
      ok: true,
      value: { sourceThreadId: 'thread-1', threadId: 'thread-copy' },
    });
    expect(requestJson).toHaveBeenNthCalledWith(
      1,
      'http://127.0.0.1:2024/threads/thread-1/state',
      expect.objectContaining({
        method: 'POST',
        body: { checkpoint: { checkpoint_id: 'cp-2' }, values: { answer: 'edited' } },
      }),
    );
    expect(requestJson).toHaveBeenNthCalledWith(
      2,
      'http://127.0.0.1:2024/threads/thread-1/copy',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('rejects unsupported checkpoint mutations before contacting upstream', async () => {
    const store = createInMemoryConnectionStore();
    store.save(
      {
        summary: {
          id: 'connection-1',
          name: 'Limited',
          kind: 'local',
          baseUrl: 'http://127.0.0.1:2024',
          runtime: { serverVersion: '1', hostKind: 'local', flags: {} },
          capabilities: {
            stateUpdate: { supported: false, reason: 'ENDPOINT_MISSING' },
            fork: { supported: false, reason: 'ENDPOINT_MISSING' },
          } as never,
        },
        source: { kind: 'local', url: 'http://127.0.0.1:2024' },
      },
      'client-1',
    );
    const requestJson = vi.fn();
    const service = createCheckpointService({ connectionStore: store, requestJson });

    await expect(service.update('connection-1', 'thread-1', 'cp-1', {})).resolves.toMatchObject({
      ok: false,
      error: { code: 'CAPABILITY_NOT_SUPPORTED' },
    });
    await expect(service.fork('connection-1', 'thread-1')).resolves.toMatchObject({
      ok: false,
      error: { code: 'CAPABILITY_NOT_SUPPORTED' },
    });
    expect(requestJson).not.toHaveBeenCalled();
  });
});
