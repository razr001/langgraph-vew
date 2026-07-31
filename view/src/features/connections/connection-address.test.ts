import { describe, expect, it, vi } from 'vitest';

import { connectToAddress, createConnectionRequestCoordinator } from './connection-api';
import {
  readLastConnectedAddress,
  saveLastConnectedAddress,
  parseConnectionAddress,
} from './connection-address';

const capabilities = {
  discovery: { supported: true, evidence: [] },
  streaming: { supported: true, evidence: [] },
  interrupt: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
  stateUpdate: { supported: true, evidence: [] },
  resume: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
  replay: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
  fork: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
} as const;

describe('parseConnectionAddress', () => {
  it.each([
    [
      '127.0.0.1:2024/',
      {
        kind: 'local',
        name: '127.0.0.1:2024',
        url: 'http://127.0.0.1:2024',
      },
    ],
    [
      'host.docker.internal:2024',
      {
        kind: 'docker',
        name: 'host.docker.internal:2024',
        url: 'http://host.docker.internal:2024',
      },
    ],
    [
      'https://graphs.example.com/api/',
      {
        kind: 'remote',
        name: 'graphs.example.com',
        url: 'https://graphs.example.com/api',
      },
    ],
    [
      'graphs.example.com',
      {
        kind: 'remote',
        name: 'graphs.example.com',
        url: 'https://graphs.example.com',
      },
    ],
  ] as const)('normalizes %s into a secure connection request', (input, expected) => {
    expect(parseConnectionAddress(input)).toEqual({ ok: true, value: expected });
  });

  it.each(['', 'ftp://127.0.0.1:2024', 'http://user:password@127.0.0.1:2024'])(
    'rejects invalid or credential-bearing address %s',
    (input) => {
      expect(parseConnectionAddress(input)).toEqual({
        ok: false,
        code: 'CONNECTION_INPUT_INVALID',
      });
    },
  );
});

describe('last connected address preference', () => {
  it('persists only the canonical URL after a successful connection', () => {
    const storage = {
      getItem: vi.fn(),
      setItem: vi.fn(),
    };

    expect(saveLastConnectedAddress('127.0.0.1:2024/', storage)).toBe('http://127.0.0.1:2024');
    expect(storage.setItem).toHaveBeenCalledWith(
      'langgraph-view.server-address',
      'http://127.0.0.1:2024',
    );
  });

  it('falls back safely when the stored preference is invalid', () => {
    const storage = {
      getItem: vi.fn().mockReturnValue('javascript:alert(1)'),
      setItem: vi.fn(),
    };

    expect(readLastConnectedAddress(storage)).toBe('http://localhost:2024');
  });
});

describe('connectToAddress', () => {
  it('submits a normalized address and validates the connection response', async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            id: 'connection-1',
            name: '127.0.0.1:2024',
            baseUrl: 'http://127.0.0.1:2024',
            capabilities,
          },
        }),
        { status: 201 },
      ),
    );

    const result = await connectToAddress('127.0.0.1:2024/', { request });

    expect(result).toEqual({
      ok: true,
      value: {
        id: 'connection-1',
        name: '127.0.0.1:2024',
        baseUrl: 'http://127.0.0.1:2024',
        capabilities,
      },
    });
    expect(request).toHaveBeenCalledWith(
      '/api/connections',
      expect.objectContaining({
        body: JSON.stringify({
          kind: 'local',
          name: '127.0.0.1:2024',
          url: 'http://127.0.0.1:2024',
        }),
        method: 'POST',
      }),
    );
  });

  it('forwards the client id header when a client id is provided', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            id: 'connection-1',
            name: '127.0.0.1:2024',
            baseUrl: 'http://127.0.0.1:2024',
            capabilities,
          },
        }),
        { status: 201 },
      ),
    );

    await connectToAddress('127.0.0.1:2024', {
      request,
      clientId: '00000000-0000-4000-8000-000000000001',
    });

    const headers = request.mock.calls[0]?.[1]?.headers as Record<string, string> | undefined;
    expect(headers?.['x-langgraph-view-client-id']).toBe('00000000-0000-4000-8000-000000000001');
  });

  it('omits the client id header when no client id is provided', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            id: 'connection-1',
            name: '127.0.0.1:2024',
            baseUrl: 'http://127.0.0.1:2024',
            capabilities,
          },
        }),
        { status: 201 },
      ),
    );

    await connectToAddress('127.0.0.1:2024', { request });

    const headers = request.mock.calls[0]?.[1]?.headers as Record<string, string> | undefined;
    expect(headers?.['x-langgraph-view-client-id']).toBeUndefined();
  });

  it('maps malformed success payloads to a stable contract diagnostic', async () => {
    const request = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ data: { id: 42 } }), { status: 201 }));

    await expect(connectToAddress('127.0.0.1:2024', { request })).resolves.toEqual({
      ok: false,
      code: 'UPSTREAM_CONTRACT_INVALID',
    });
  });

  it('passes an abort signal to the request boundary', async () => {
    const controller = new AbortController();
    const request = vi.fn().mockRejectedValue(new DOMException('Aborted', 'AbortError'));

    const pending = connectToAddress('127.0.0.1:2024', {
      request,
      signal: controller.signal,
    });
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(request).toHaveBeenCalledWith(
      '/api/connections',
      expect.objectContaining({ signal: controller.signal }),
    );
  });
});

describe('createConnectionRequestCoordinator', () => {
  it('marks an older response as superseded when a newer address finishes first', async () => {
    let resolveFirst: ((response: Response) => void) | undefined;
    const firstResponse = new Promise<Response>((resolve) => {
      resolveFirst = resolve;
    });
    const request = vi
      .fn()
      .mockReturnValueOnce(firstResponse)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'connection-2',
              name: 'localhost:2124',
              baseUrl: 'http://localhost:2124',
              capabilities,
            },
          }),
          { status: 201 },
        ),
      );
    const coordinator = createConnectionRequestCoordinator({ request });

    const older = coordinator.connect('127.0.0.1:2024');
    const newer = coordinator.connect('localhost:2124');

    await expect(newer).resolves.toMatchObject({
      status: 'completed',
      result: { ok: true, value: { id: 'connection-2' } },
    });
    resolveFirst?.(
      new Response(
        JSON.stringify({
          data: {
            id: 'connection-1',
            name: '127.0.0.1:2024',
            baseUrl: 'http://127.0.0.1:2024',
            capabilities,
          },
        }),
        { status: 201 },
      ),
    );
    await expect(older).resolves.toEqual({ status: 'superseded' });
  });
});
