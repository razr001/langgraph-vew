import { describe, expect, it } from 'vitest';

import { createConnectionService } from './connection-service';
import { createInMemoryConnectionStore } from './connection-store';

const openApi = {
  paths: {
    '/assistants/search': { post: {} },
    '/assistants/{assistant_id}/graph': { get: {} },
    '/assistants/{assistant_id}/schemas': { get: {} },
    '/threads/{thread_id}/runs/stream': { post: {} },
  },
};

describe('connection service', () => {
  it('returns a sanitized connection and forwards credentials only upstream', async () => {
    const requests: { url: string; authorization?: string | undefined }[] = [];
    const stored: unknown[] = [];
    const service = createConnectionService({
      connectionStore: {
        get: () => undefined,
        save: (connection) => stored.push(connection),
        getClientId: () => undefined,
      },
      resolveHost: () => Promise.resolve(['127.0.0.1']),
      requestJson: (url, init) => {
        requests.push({ url, authorization: init.authorization });
        return Promise.resolve(
          url.endsWith('/info')
            ? { version: '0.11.2', flags: {}, host: { kind: 'self-hosted' } }
            : openApi,
        );
      },
      createId: () => 'connection-1',
    });

    const result = await service.create(
      {
        name: 'Local graph',
        kind: 'local',
        url: 'http://127.0.0.1:2024',
        apiKey: 'secret-value',
      },
      'client-1',
    );

    expect(result).toMatchObject({
      ok: true,
      value: {
        id: 'connection-1',
        name: 'Local graph',
        baseUrl: 'http://127.0.0.1:2024',
        runtime: { serverVersion: '0.11.2' },
        capabilities: { discovery: { supported: true } },
      },
    });
    expect(JSON.stringify(result)).not.toContain('secret-value');
    expect(stored).toMatchObject([
      {
        summary: { id: 'connection-1' },
        credential: 'secret-value',
      },
    ]);
    expect(requests).toEqual([
      {
        url: 'http://127.0.0.1:2024/info',
        authorization: 'Bearer secret-value',
      },
      {
        url: 'http://127.0.0.1:2024/openapi.json',
        authorization: 'Bearer secret-value',
      },
    ]);
  });

  it('maps invalid input and upstream failures to stable diagnostics', async () => {
    const service = createConnectionService({
      connectionStore: {
        get: () => undefined,
        save: () => undefined,
        getClientId: () => undefined,
      },
      resolveHost: () => Promise.resolve(['127.0.0.1']),
      requestJson: () => Promise.reject(new Error('secret upstream detail')),
      createId: () => 'connection-1',
    });

    await expect(
      service.create({ name: '', kind: 'local', url: 'not-a-url' }, 'client-1'),
    ).resolves.toMatchObject({ ok: false, error: { code: 'CONNECTION_INPUT_INVALID' } });
    const failed = await service.create(
      {
        name: 'Local graph',
        kind: 'local',
        url: 'http://127.0.0.1:2024',
      },
      'client-1',
    );
    expect(failed).toEqual({
      ok: false,
      error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
    });
    expect(JSON.stringify(failed)).not.toContain('secret upstream detail');
  });

  it('connects to a compatible LangGraph CLI server when OpenAPI is unavailable', async () => {
    const service = createConnectionService({
      connectionStore: {
        get: () => undefined,
        save: () => undefined,
        getClientId: () => undefined,
      },
      resolveHost: () => Promise.resolve(['::1', '127.0.0.1']),
      requestJson: (url) =>
        url.endsWith('/info')
          ? Promise.resolve({
              version: '1.4.3',
              context: 'js',
              flags: { assistants: true },
            })
          : Promise.reject(new Error('Upstream request failed with status 404')),
      createId: () => 'connection-1',
    });

    await expect(
      service.create(
        {
          name: 'localhost:2024',
          kind: 'local',
          url: 'http://localhost:2024',
        },
        'client-1',
      ),
    ).resolves.toMatchObject({
      ok: true,
      value: {
        baseUrl: 'http://localhost:2024',
        capabilities: {
          discovery: { supported: true },
          streaming: { supported: true },
          stateUpdate: { supported: true },
        },
      },
    });
  });

  it('negotiates review support from runs/stream without a commands endpoint', async () => {
    const service = createConnectionService({
      connectionStore: {
        get: () => undefined,
        save: () => undefined,
        getClientId: () => undefined,
      },
      resolveHost: () => Promise.resolve(['127.0.0.1']),
      requestJson: (url) =>
        Promise.resolve(
          url.endsWith('/info')
            ? {
                version: '1.4.3',
                context: 'js',
                flags: { assistants: true },
              }
            : {
                paths: {
                  '/assistants/search': { post: {} },
                  '/assistants/{assistant_id}/graph': { get: {} },
                  '/assistants/{assistant_id}/schemas': { get: {} },
                  '/threads/{thread_id}/runs/stream': { post: {} },
                  '/threads/{thread_id}/state': { get: {}, post: {} },
                  '/threads/{thread_id}/history': { get: {} },
                  '/threads/{thread_id}/copy': { post: {} },
                },
              },
        ),
      createId: () => 'connection-1',
    });

    await expect(
      service.create(
        {
          name: 'Standard CLI',
          kind: 'local',
          url: 'http://127.0.0.1:2024',
        },
        'client-1',
      ),
    ).resolves.toMatchObject({
      ok: true,
      value: {
        capabilities: {
          interrupt: { supported: true },
          resume: { supported: true },
        },
      },
    });
  });
});

describe('multi-user connection coexistence', () => {
  function buildService() {
    const store = createInMemoryConnectionStore();
    let counter = 0;
    const service = createConnectionService({
      connectionStore: store,
      resolveHost: () => Promise.resolve(['127.0.0.1']),
      requestJson: (url) =>
        Promise.resolve(
          url.endsWith('/info')
            ? { version: '1.4.3', context: 'js', flags: { assistants: true } }
            : {
                paths: {
                  '/assistants/search': { post: {} },
                  '/assistants/{assistant_id}/graph': { get: {} },
                  '/assistants/{assistant_id}/schemas': { get: {} },
                  '/threads/{thread_id}/runs/stream': { post: {} },
                },
              },
        ),
      createId: () => `connection-${String(++counter)}`,
    });
    return { service, store };
  }

  it('keeps both clients connected and evicts only the reconnecting client', async () => {
    const { service, store } = buildService();

    const first = await service.create(
      { name: 'a', kind: 'local', url: 'http://127.0.0.1:2024' },
      'client-a',
    );
    const second = await service.create(
      { name: 'b', kind: 'local', url: 'http://127.0.0.1:2124' },
      'client-b',
    );

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;

    expect(store.get(first.value.id)).toBeDefined();
    expect(store.get(second.value.id)).toBeDefined();

    const refreshed = await service.create(
      { name: 'a', kind: 'local', url: 'http://127.0.0.1:2024' },
      'client-a',
    );
    expect(refreshed.ok).toBe(true);
    if (!refreshed.ok) return;

    expect(store.get(first.value.id)).toBeUndefined();
    expect(store.get(refreshed.value.id)).toBeDefined();
    expect(store.get(second.value.id)).toBeDefined();
  });
});
