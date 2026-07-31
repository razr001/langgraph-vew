import { describe, expect, it } from 'vitest';

import { createInMemoryConnectionStore, type StoredConnection } from './connection-store';

function connection(id: string, port: string): StoredConnection {
  return {
    summary: {
      id,
      name: id,
      kind: 'local',
      baseUrl: `http://127.0.0.1:${port}`,
      runtime: { serverVersion: '1', hostKind: 'self-hosted', flags: {} },
      capabilities: {} as never,
    },
    source: {
      kind: 'local',
      url: `http://127.0.0.1:${port}`,
    },
  };
}

describe('in-memory connection store', () => {
  it('keeps separate connections for distinct clients', () => {
    const store = createInMemoryConnectionStore();
    const first = connection('conn-a', '2024');
    const second = connection('conn-b', '2124');

    store.save(first, 'client-a');
    store.save(second, 'client-b');

    expect(store.get('conn-a')).toEqual(first);
    expect(store.get('conn-b')).toEqual(second);
  });

  it('replaces only the reconnecting client connection', () => {
    const store = createInMemoryConnectionStore();
    const first = connection('conn-a', '2024');
    const refreshed = connection('conn-a2', '2024');
    const other = connection('conn-b', '2124');

    store.save(first, 'client-a');
    store.save(other, 'client-b');
    store.save(refreshed, 'client-a');

    expect(store.get('conn-a')).toBeUndefined();
    expect(store.get('conn-a2')).toEqual(refreshed);
    expect(store.get('conn-b')).toEqual(other);
  });

  it('exposes the owning client id for a connection', () => {
    const store = createInMemoryConnectionStore();
    const first = connection('conn-a', '2024');

    expect(store.getClientId('conn-a')).toBeUndefined();
    store.save(first, 'client-a');
    expect(store.getClientId('conn-a')).toBe('client-a');
  });

  it('clears the client id mapping when a client reconnects', () => {
    const store = createInMemoryConnectionStore();
    const first = connection('conn-a', '2024');
    const refreshed = connection('conn-a2', '2024');

    store.save(first, 'client-a');
    store.save(refreshed, 'client-a');

    expect(store.getClientId('conn-a')).toBeUndefined();
    expect(store.getClientId('conn-a2')).toBe('client-a');
  });
});
