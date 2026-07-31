import { lookup } from 'node:dns/promises';

const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 5_000;

export async function resolveHost(hostname: string): Promise<readonly string[]> {
  return (await lookup(hostname, { all: true, verbatim: true })).map((address) => address.address);
}

async function readBoundedBody(response: Response): Promise<string> {
  const declaredSize = Number(response.headers.get('content-length') ?? 0);
  if (declaredSize > MAX_RESPONSE_BYTES) {
    throw new Error('Upstream response exceeded size limit');
  }
  const body = await response.arrayBuffer();
  if (body.byteLength > MAX_RESPONSE_BYTES) {
    throw new Error('Upstream response exceeded size limit');
  }
  return new TextDecoder().decode(body);
}

export async function requestJson(
  url: string,
  init: {
    readonly authorization?: string | undefined;
    readonly method?: 'GET' | 'POST';
    readonly body?: unknown;
  },
): Promise<unknown> {
  const headers = new Headers({ accept: 'application/json' });
  if (init.body !== undefined) headers.set('content-type', 'application/json');
  if (init.authorization) {
    headers.set('authorization', init.authorization);
  }

  const response = await fetch(url, {
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    headers,
    method: init.method ?? 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Upstream request failed with status ${String(response.status)}`);
  }
  return JSON.parse(await readBoundedBody(response)) as unknown;
}

export type JsonRequester = typeof requestJson;

export async function requestStream(
  url: string,
  init: {
    readonly authorization?: string | undefined;
    readonly method: 'GET' | 'POST';
    readonly body?: unknown;
    readonly lastEventId?: string | undefined;
  },
): Promise<Response> {
  const headers = new Headers({ accept: 'text/event-stream' });
  if (init.body !== undefined) headers.set('content-type', 'application/json');
  if (init.authorization) headers.set('authorization', init.authorization);
  if (init.lastEventId) headers.set('last-event-id', init.lastEventId);
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, 30_000);
  try {
    return await fetch(url, {
      method: init.method,
      headers,
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      redirect: 'error',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}
