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

export interface AppDependencies {
  readonly connectionService?: ConnectionService;
  readonly connectionStore?: ConnectionStore;
}

export function buildApp(dependencies: AppDependencies = {}) {
  const app = Fastify({
    bodyLimit: 16 * 1024,
    logController: new LogController({ disableRequestLogging: true }),
    logger: false,
  });
  const connectionService =
    dependencies.connectionService ??
    createConnectionService({
      connectionStore: dependencies.connectionStore ?? createInMemoryConnectionStore(),
      resolveHost,
      requestJson,
      createId: randomUUID,
    });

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

  return app;
}
