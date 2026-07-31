import { describe, expect, it, vi } from 'vitest';

import { createInMemoryConnectionStore } from '../connections/connection-store';
import { createThreadService } from './thread-service';

function connectionStore() {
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
  return store;
}

describe('ThreadService', () => {
  it('lists graph threads newest first with a bounded upstream query', async () => {
    const requestJson = vi.fn().mockResolvedValue([
      {
        thread_id: 'thread-2',
        created_at: '2026-07-29T08:00:00Z',
        updated_at: '2026-07-29T10:00:00Z',
        metadata: { graph_id: 'weather_agent', langgraph_view_client_id: 'client-1' },
        status: 'idle',
      },
    ]);
    const service = createThreadService({
      connectionStore: connectionStore(),
      requestJson,
    });

    await expect(service.list('connection-1', 'weather_agent')).resolves.toMatchObject({
      ok: true,
      value: [{ threadId: 'thread-2', status: 'idle' }],
    });
    expect(requestJson).toHaveBeenCalledWith('http://127.0.0.1:2024/threads/search', {
      authorization: undefined,
      method: 'POST',
      body: {
        metadata: { graph_id: 'weather_agent', langgraph_view_client_id: 'client-1' },
        limit: 100,
        offset: 0,
        sort_by: 'updated_at',
        sort_order: 'desc',
        select: ['thread_id', 'created_at', 'updated_at', 'metadata', 'status'],
      },
    });
  });

  it('loads and validates the selected thread state', async () => {
    const requestJson = vi.fn().mockResolvedValue({
      values: { messages: [{ type: 'human', content: 'weather in sf' }] },
      next: [],
      tasks: [],
      checkpoint: { thread_id: 'thread-2', checkpoint_id: 'cp-2' },
      metadata: {},
      created_at: '2026-07-29T10:00:00Z',
    });
    const service = createThreadService({
      connectionStore: connectionStore(),
      requestJson,
    });

    await expect(service.getState('connection-1', 'thread-2')).resolves.toMatchObject({
      ok: true,
      value: {
        checkpoint: { threadId: 'thread-2', checkpointId: 'cp-2' },
        values: { messages: [{ type: 'human', content: 'weather in sf' }] },
      },
    });
    expect(requestJson).toHaveBeenCalledWith('http://127.0.0.1:2024/threads/thread-2/state', {
      authorization: undefined,
    });
  });

  it('rejects malformed thread search results', async () => {
    const service = createThreadService({
      connectionStore: connectionStore(),
      requestJson: vi.fn().mockResolvedValue([{ thread_id: '' }]),
    });

    await expect(service.list('connection-1', 'weather_agent')).resolves.toMatchObject({
      ok: false,
      error: { code: 'UPSTREAM_CONTRACT_INVALID' },
    });
  });
});
