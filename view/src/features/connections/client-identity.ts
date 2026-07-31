const CLIENT_ID_KEY = 'langgraph-view.client-id';
const clientIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

type ClientIdStorage = Pick<Storage, 'getItem' | 'setItem'>;

function resolveStorage(storage?: ClientIdStorage): ClientIdStorage | undefined {
  if (storage) return storage;
  if (typeof localStorage === 'undefined') return undefined;
  return localStorage;
}

export function readClientId(storage?: ClientIdStorage): string | undefined {
  const store = resolveStorage(storage);
  if (!store) return undefined;
  try {
    const value = store.getItem(CLIENT_ID_KEY);
    return value && clientIdPattern.test(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function ensureClientId(storage?: ClientIdStorage): string {
  const existing = readClientId(storage);
  if (existing) return existing;
  const generated = crypto.randomUUID();
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(CLIENT_ID_KEY, generated);
    } catch {
      // Ignore storage failures; the generated id still identifies this session.
    }
  }
  return generated;
}
