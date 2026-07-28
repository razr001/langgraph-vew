import { describe, expect, it, vi } from 'vitest';

import { createInMemoryConnectionStore } from '../connections/connection-store.js';
import { createCheckpointService } from './checkpoint-service.js';

describe('CheckpointService', () => {
  it('normalizes checkpoint ancestry from thread history', async () => {
    const store = createInMemoryConnectionStore();
    store.save({
      summary: {
        id: 'connection-1',
        name: 'Local',
        kind: 'local',
        baseUrl: 'http://127.0.0.1:2024',
        runtime: { serverVersion: '1', hostKind: 'local', flags: {} },
        capabilities: {} as never,
      },
      source: { kind: 'local', url: 'http://127.0.0.1:2024' },
    });
    const service = createCheckpointService({
      connectionStore: store,
      requestJson: vi.fn().mockResolvedValue([
        {
          values: { answer: 'ok' },
          next: [],
          tasks: [],
          checkpoint: { checkpoint_id: 'cp-2' },
          parent_checkpoint: { checkpoint_id: 'cp-1' },
          metadata: {},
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
        },
      ],
    });
  });
});
