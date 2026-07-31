import { describe, expect, it } from 'vitest';

import { createInMemoryConnectionStore } from '../connections/connection-store';
import { createGraphService } from './graph-service';

describe('graph service', () => {
  it('discovers assistants and loads normalized topology with stored credentials', async () => {
    const store = createInMemoryConnectionStore();
    store.save(
      {
        summary: {
          id: 'connection-1',
          name: 'Local',
          kind: 'local',
          baseUrl: 'http://127.0.0.1:2024',
          runtime: { serverVersion: '0.11.2', hostKind: 'self-hosted', flags: {} },
          capabilities: {
            discovery: { supported: true, evidence: [] },
            streaming: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
            interrupt: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
            stateUpdate: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
            resume: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
            replay: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
            fork: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
          },
        },
        credential: 'secret',
        source: { kind: 'local', url: 'http://127.0.0.1:2024' },
      },
      'client-1',
    );
    const requests: string[] = [];
    const service = createGraphService({
      connectionStore: store,
      requestJson: (url) => {
        requests.push(url);
        return Promise.resolve(
          url.endsWith('/assistants/search')
            ? [
                {
                  assistant_id: '11111111-1111-4111-8111-111111111111',
                  graph_id: 'weather',
                  config: {},
                  created_at: '2026-07-29T00:00:00Z',
                  updated_at: '2026-07-29T00:00:00Z',
                  metadata: {},
                },
              ]
            : {
                nodes: [{ id: '__start__' }, { id: 'agent' }, { id: '__end__' }],
                edges: [
                  { source: '__start__', target: 'agent' },
                  { source: 'agent', target: '__end__' },
                ],
              },
        );
      },
    });

    await expect(service.list('connection-1')).resolves.toMatchObject({
      ok: true,
      value: [{ graphId: 'weather' }],
    });
    await expect(
      service.getTopology('connection-1', '11111111-1111-4111-8111-111111111111'),
    ).resolves.toMatchObject({
      ok: true,
      value: { nodes: [{ id: '__start__' }, { id: 'agent' }, { id: '__end__' }] },
    });
    expect(requests).toEqual([
      'http://127.0.0.1:2024/assistants/search',
      'http://127.0.0.1:2024/assistants/11111111-1111-4111-8111-111111111111/graph?xray=true',
    ]);
  });

  it('returns a stable diagnostic for missing connections', async () => {
    const service = createGraphService({
      connectionStore: createInMemoryConnectionStore(),
      requestJson: () => Promise.reject(new Error('not called')),
    });

    await expect(service.list('missing')).resolves.toEqual({
      ok: false,
      error: { code: 'CONNECTION_NOT_FOUND', recoverable: true },
    });
  });
});
