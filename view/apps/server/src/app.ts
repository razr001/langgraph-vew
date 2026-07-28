import { randomUUID } from 'node:crypto';

import Fastify, { LogController } from 'fastify';

import {
  createConnectionService,
  type ConnectionInput,
  type ConnectionService,
} from './connections/connection-service.js';
import {
  createInMemoryConnectionStore,
  type ConnectionStore,
} from './connections/connection-store.js';
import { requestJson, resolveHost } from './connections/upstream-transport.js';
import { createGraphService, type GraphService } from './graphs/graph-service.js';

export interface AppDependencies {
  readonly connectionService?: ConnectionService;
  readonly connectionStore?: ConnectionStore;
  readonly graphService?: GraphService;
}

export function buildApp(dependencies: AppDependencies = {}) {
  const app = Fastify({
    bodyLimit: 16 * 1024,
    logController: new LogController({ disableRequestLogging: true }),
    logger: false,
  });
  const connectionStore = dependencies.connectionStore ?? createInMemoryConnectionStore();
  const connectionService =
    dependencies.connectionService ??
    createConnectionService({
      connectionStore,
      resolveHost,
      requestJson,
      createId: randomUUID,
    });
  const graphService =
    dependencies.graphService ?? createGraphService({ connectionStore, requestJson });

  app.get('/api/health', () => ({ status: 'ok' }));
  app.post<{ Body: ConnectionInput }>('/api/connections', async (request, reply) => {
    const result = await connectionService.create(request.body);
    if (!result.ok) {
      const statusCode =
        result.error.code === 'UPSTREAM_UNREACHABLE' ||
        result.error.code === 'UPSTREAM_CONTRACT_INVALID'
          ? 502
          : 422;
      return reply.code(statusCode).send({ error: result.error });
    }
    return reply.code(201).send({ data: result.value });
  });
  app.get<{ Params: { connectionId: string } }>(
    '/api/connections/:connectionId/graphs',
    async (request, reply) => {
      const result = await graphService.list(request.params.connectionId);
      return result.ok
        ? reply.send({ data: result.value })
        : reply.code(result.error.code === 'CONNECTION_NOT_FOUND' ? 404 : 502).send({
            error: result.error,
          });
    },
  );
  app.get<{ Params: { assistantId: string; connectionId: string } }>(
    '/api/connections/:connectionId/graphs/:assistantId',
    async (request, reply) => {
      const result = await graphService.getTopology(
        request.params.connectionId,
        request.params.assistantId,
      );
      return result.ok
        ? reply.send({ data: result.value })
        : reply.code(result.error.code === 'CONNECTION_NOT_FOUND' ? 404 : 502).send({
            error: result.error,
          });
    },
  );

  return app;
}
