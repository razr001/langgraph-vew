import type { ConnectionService, ConnectionSummary, GraphService } from '@/lib/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { POST as postConnection } from '@/app/api/connections/route';
import { GET as getGraphs } from '@/app/api/connections/[connectionId]/graphs/route';
import { GET as getTopology } from '@/app/api/connections/[connectionId]/graphs/[assistantId]/route';
import { GET as getSchema } from '@/app/api/connections/[connectionId]/graphs/[assistantId]/schema/route';
import { setServicesForTesting } from '@/lib/server/container';

import { ctx, jsonBody, req } from './helpers';

afterEach(() => {
  setServicesForTesting();
});

const CLIENT_ID = '00000000-0000-4000-8000-000000000001';
const clientIdHeader = { 'x-langgraph-view-client-id': CLIENT_ID } as const;

const createdConnection: ConnectionSummary = {
  id: 'connection-1',
  name: 'Local graph',
  kind: 'local',
  baseUrl: 'http://127.0.0.1:2024',
  runtime: { serverVersion: '0.11.2', hostKind: 'self-hosted', flags: {} },
  capabilities: {
    discovery: { supported: true, evidence: [] },
    streaming: { supported: true, evidence: [] },
    interrupt: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
    stateUpdate: { supported: true, evidence: [] },
    resume: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
    replay: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
    fork: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
  },
};

describe('connection route', () => {
  it('maps service success to a created response without credentials', async () => {
    const create = vi.fn().mockResolvedValue({ ok: true, value: createdConnection });
    const connectionService: ConnectionService = { create };
    setServicesForTesting({ connectionService });

    const response = await postConnection(
      req(
        '/api/connections',
        jsonBody(
          {
            name: 'Local graph',
            kind: 'local',
            url: 'http://127.0.0.1:2024',
            apiKey: 'secret-value',
          },
          clientIdHeader,
        ),
      ),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      data: { id: 'connection-1', capabilities: { discovery: { supported: true } } },
    });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Local graph', url: 'http://127.0.0.1:2024' }),
      CLIENT_ID,
    );
  });

  it('maps upstream failures to 502', async () => {
    const connectionService: ConnectionService = {
      create: () =>
        Promise.resolve({ ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } }),
    };
    setServicesForTesting({ connectionService });

    const response = await postConnection(
      req(
        '/api/connections',
        jsonBody({ name: 'Graph', kind: 'remote', url: 'https://x' }, clientIdHeader),
      ),
    );

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
    });
  });

  it('maps input failures to 422', async () => {
    const connectionService: ConnectionService = {
      create: () =>
        Promise.resolve({
          ok: false,
          error: { code: 'CONNECTION_INPUT_INVALID', recoverable: true },
        }),
    };
    setServicesForTesting({ connectionService });

    const response = await postConnection(
      req(
        '/api/connections',
        jsonBody({ name: 'Graph', kind: 'remote', url: 'https://x' }, clientIdHeader),
      ),
    );

    expect(response.status).toBe(422);
  });

  it('rejects requests without a client id header', async () => {
    const create = vi.fn();
    const connectionService: ConnectionService = { create };
    setServicesForTesting({ connectionService });

    const response = await postConnection(
      req('/api/connections', jsonBody({ name: 'Graph', kind: 'remote', url: 'https://x' })),
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: { code: 'CONNECTION_INPUT_INVALID', recoverable: true },
    });
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects requests with a malformed client id header', async () => {
    const create = vi.fn();
    const connectionService: ConnectionService = { create };
    setServicesForTesting({ connectionService });

    const response = await postConnection(
      req(
        '/api/connections',
        jsonBody(
          { name: 'Graph', kind: 'remote', url: 'https://x' },
          { 'x-langgraph-view-client-id': 'not-a-uuid' },
        ),
      ),
    );

    expect(response.status).toBe(422);
    expect(create).not.toHaveBeenCalled();
  });
});

describe('graph routes', () => {
  const graphService: GraphService = {
    list: () =>
      Promise.resolve({ ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } }),
    getTopology: () =>
      Promise.resolve({ ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } }),
    getSchema: () =>
      Promise.resolve({ ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } }),
  };

  it('maps connection-not-found on list to 404', async () => {
    setServicesForTesting({ graphService });
    const response = await getGraphs(
      req('/api/connections/c1/graphs'),
      ctx({ connectionId: 'c1' }),
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: 'CONNECTION_NOT_FOUND', recoverable: true },
    });
  });

  it('maps connection-not-found on topology to 404', async () => {
    setServicesForTesting({ graphService });
    const response = await getTopology(
      req('/api/connections/c1/graphs/a1'),
      ctx({ connectionId: 'c1', assistantId: 'a1' }),
    );
    expect(response.status).toBe(404);
  });

  it('maps connection-not-found on schema to 404', async () => {
    setServicesForTesting({ graphService });
    const response = await getSchema(
      req('/api/connections/c1/graphs/a1/schema'),
      ctx({ connectionId: 'c1', assistantId: 'a1' }),
    );
    expect(response.status).toBe(404);
  });
});
