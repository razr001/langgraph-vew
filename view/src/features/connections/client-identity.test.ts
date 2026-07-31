import { describe, expect, it } from 'vitest';

import { ensureClientId, readClientId } from './client-identity';

function fakeStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

describe('client identity', () => {
  it('generates and persists a uuid on first ensure', () => {
    const storage = fakeStorage();
    const id = ensureClientId(storage);

    expect(id).toMatch(uuidPattern);
    expect(storage.getItem('langgraph-view.client-id')).toBe(id);
  });

  it('reuses an existing valid client id without regenerating', () => {
    const existing = '11111111-2222-4333-8444-555555555555';
    const storage = fakeStorage({ 'langgraph-view.client-id': existing });

    expect(ensureClientId(storage)).toBe(existing);
    expect(storage.getItem('langgraph-view.client-id')).toBe(existing);
  });

  it('regenerates when the stored value is malformed', () => {
    const storage = fakeStorage({ 'langgraph-view.client-id': 'not-a-uuid' });
    const id = ensureClientId(storage);

    expect(id).toMatch(uuidPattern);
    expect(id).not.toBe('not-a-uuid');
    expect(storage.getItem('langgraph-view.client-id')).toBe(id);
  });

  it('readClientId ignores malformed stored values', () => {
    const storage = fakeStorage({ 'langgraph-view.client-id': 'bad' });
    expect(readClientId(storage)).toBeUndefined();
  });

  it('readClientId returns undefined when no value is stored', () => {
    expect(readClientId(fakeStorage())).toBeUndefined();
  });
});
