import { describe, expect, it } from 'vitest';

import { createInMemoryConnectionStore, type StoredConnection } from './connection-store.js';

function connection(id: string): StoredConnection {
  return {
    summary: {
      id,
      name: id,
      kind: 'local',
      baseUrl: `http://127.0.0.1:${id === 'first' ? '2024' : '2124'}`,
      runtime: { serverVersion: '1', hostKind: 'self-hosted', flags: {} },
      capabilities: {} as never,
    },
    source: {
      kind: 'local',
      url: `http://127.0.0.1:${id === 'first' ? '2024' : '2124'}`,
    },
  };
}

describe('in-memory connection store', () => {
  it('keeps only the active connection for the current server session', () => {
    const store = createInMemoryConnectionStore();
    const first = connection('first');
    const second = connection('second');

    store.save(first);
    store.save(second);

    expect(store.get('first')).toBeUndefined();
    expect(store.get('second')).toEqual(second);
  });
});
