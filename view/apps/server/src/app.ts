import { randomUUID } from 'node:crypto';

import Fastify, { LogController, type FastifyReply, type FastifyRequest } from 'fastify';

import {
  createCheckpointService,
  type CheckpointService,
} from './checkpoints/checkpoint-service.js';
import {
  createConnectionService,
  type ConnectionInput,
  type ConnectionService,
} from './connections/connection-service.js';
import {
  createInMemoryConnectionStore,
  type ConnectionStore,
} from './connections/connection-store.js';
import { requestJson, requestStream, resolveHost } from './connections/upstream-transport.js';
import { createGraphService, type GraphService } from './graphs/graph-service.js';
import {
  type CheckpointRunInput,
  createRunService,
  type RunInput,
  type RunService,
} from './runs/run-service.js';
import { createReviewService, type ReviewService } from './runs/review-service.js';
import {
  createInMemoryWorkspaceStore,
  parseWorkspaceUpdate,
  type WorkspaceStore,
} from './storage/workspace-store.js';
import { registerStaticWeb } from './static-web.js';
import { createThreadService, type ThreadService } from './threads/thread-service.js';
import { createTelemetry, type Telemetry } from './observability/telemetry.js';

export interface AppDependencies {
  readonly connectionService?: ConnectionService;
  readonly checkpointService?: CheckpointService;
  readonly connectionStore?: ConnectionStore;
  readonly graphService?: GraphService;
  readonly runService?: RunService;
  readonly reviewService?: ReviewService;
  readonly threadService?: ThreadService;
  readonly workspaceStore?: WorkspaceStore;
  readonly telemetry?: Telemetry;
  readonly webDirectory?: string;
}

async function relayStream(
  request: FastifyRequest,
  reply: FastifyReply,
  response: Response,
  threadId: string,
  telemetry: Telemetry,
) {
  telemetry.record('stream.started', { threadId });
  reply.hijack();
  reply.raw.writeHead(response.status, {
    'cache-control': 'no-cache, no-transform',
    'content-type': response.headers.get('content-type') ?? 'text/event-stream',
    'x-thread-id': threadId,
  });
  const reader = response.body?.getReader();
  request.raw.once('close', () => void reader?.cancel());
  try {
    if (reader) {
      while (!reply.raw.destroyed) {
        const chunk = await reader.read();
        if (chunk.done) break;
        reply.raw.write(chunk.value);
      }
    }
    telemetry.record('stream.completed', { threadId });
  } catch (error) {
    telemetry.record('stream.failed', {
      code: error instanceof Error ? error.name : 'UNKNOWN_STREAM_ERROR',
      threadId,
    });
    throw error;
  } finally {
    if (!reply.raw.destroyed) reply.raw.end();
  }
}

export function buildApp(dependencies: AppDependencies = {}) {
  const app = Fastify({
    bodyLimit: 16 * 1024,
    logController: new LogController({ disableRequestLogging: true }),
    logger: false,
  });
  const connectionStore = dependencies.connectionStore ?? createInMemoryConnectionStore();
  const telemetry = dependencies.telemetry ?? createTelemetry();
  const checkpointService =
    dependencies.checkpointService ?? createCheckpointService({ connectionStore, requestJson });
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
  const runService =
    dependencies.runService ?? createRunService({ connectionStore, requestJson, requestStream });
  const reviewService =
    dependencies.reviewService ??
    createReviewService({ connectionStore, requestJson, requestStream, telemetry });
  const threadService =
    dependencies.threadService ?? createThreadService({ connectionStore, requestJson });
  const workspaceStore = dependencies.workspaceStore ?? createInMemoryWorkspaceStore();

  app.addHook('onRequest', async (_request, reply) => {
    reply.headers({
      'content-security-policy':
        "default-src 'self'; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'",
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
    });
  });
  app.addHook('onResponse', async (request, reply) => {
    telemetry.record('request.completed', {
      method: request.method,
      route: request.routeOptions.url,
      statusCode: reply.statusCode,
    });
  });

  app.get('/api/health', () => ({ status: 'ok' }));
  app.get('/api/diagnostics', () => ({ data: telemetry.snapshot() }));
  app.get('/api/workspace', () => ({ data: workspaceStore.read() }));
  app.put<{ Body: unknown }>('/api/workspace', async (request, reply) => {
    const update = parseWorkspaceUpdate(request.body);
    if (!update) {
      return reply
        .code(422)
        .send({ error: { code: 'WORKSPACE_INPUT_INVALID', recoverable: true } });
    }
    workspaceStore.update(update);
    return reply.send({ data: workspaceStore.read() });
  });
  app.patch<{ Body: unknown }>('/api/workspace/preferences', async (request, reply) => {
    return workspaceStore.setPreferences(request.body)
      ? reply.send({ data: workspaceStore.read().preferences })
      : reply.code(422).send({ error: { code: 'WORKSPACE_INPUT_INVALID', recoverable: true } });
  });
  app.put<{ Body: unknown; Params: { graphId: string } }>(
    '/api/workspace/layouts/:graphId',
    async (request, reply) => {
      return workspaceStore.setGraphLayout(request.params.graphId, request.body)
        ? reply.send({ data: workspaceStore.read().graphLayouts[request.params.graphId] })
        : reply.code(422).send({ error: { code: 'WORKSPACE_INPUT_INVALID', recoverable: true } });
    },
  );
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
  app.get<{ Params: { assistantId: string; connectionId: string } }>(
    '/api/connections/:connectionId/graphs/:assistantId/schema',
    async (request, reply) => {
      const result = await graphService.getSchema(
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
  app.get<{
    Params: { connectionId: string };
    Querystring: { graphId?: string };
  }>('/api/connections/:connectionId/threads', async (request, reply) => {
    if (!request.query.graphId) {
      return reply.code(422).send({ error: { code: 'THREAD_QUERY_INVALID', recoverable: true } });
    }
    const result = await threadService.list(request.params.connectionId, request.query.graphId);
    return result.ok
      ? reply.send({ data: result.value })
      : reply.code(result.error.code === 'CONNECTION_NOT_FOUND' ? 404 : 502).send({
          error: result.error,
        });
  });
  app.get<{ Params: { connectionId: string; threadId: string } }>(
    '/api/connections/:connectionId/threads/:threadId/state',
    async (request, reply) => {
      const result = await threadService.getState(
        request.params.connectionId,
        request.params.threadId,
      );
      return result.ok
        ? reply.send({ data: result.value })
        : reply.code(result.error.code === 'CONNECTION_NOT_FOUND' ? 404 : 502).send({
            error: result.error,
          });
    },
  );
  app.get<{ Params: { connectionId: string; threadId: string } }>(
    '/api/connections/:connectionId/threads/:threadId/checkpoints',
    async (request, reply) => {
      const result = await checkpointService.list(
        request.params.connectionId,
        request.params.threadId,
      );
      return result.ok
        ? reply.send({ data: result.value })
        : reply.code(result.error.code === 'CONNECTION_NOT_FOUND' ? 404 : 502).send({
            error: result.error,
          });
    },
  );
  app.post<{
    Body: { values?: unknown };
    Params: { checkpointId: string; connectionId: string; threadId: string };
  }>(
    '/api/connections/:connectionId/threads/:threadId/checkpoints/:checkpointId/state',
    async (request, reply) => {
      const result = await checkpointService.update(
        request.params.connectionId,
        request.params.threadId,
        request.params.checkpointId,
        request.body.values,
      );
      if (result.ok) return reply.send({ data: result.value });
      const statusCode =
        result.error.code === 'CONNECTION_NOT_FOUND'
          ? 404
          : result.error.code === 'CAPABILITY_NOT_SUPPORTED'
            ? 409
            : result.error.code === 'STATE_INPUT_INVALID'
              ? 422
              : 502;
      return reply.code(statusCode).send({ error: result.error });
    },
  );
  app.post<{ Params: { connectionId: string; threadId: string } }>(
    '/api/connections/:connectionId/threads/:threadId/fork',
    async (request, reply) => {
      const result = await checkpointService.fork(
        request.params.connectionId,
        request.params.threadId,
      );
      if (result.ok) return reply.code(201).send({ data: result.value });
      const statusCode =
        result.error.code === 'CONNECTION_NOT_FOUND'
          ? 404
          : result.error.code === 'CAPABILITY_NOT_SUPPORTED'
            ? 409
            : 502;
      return reply.code(statusCode).send({ error: result.error });
    },
  );
  app.post<{ Body: RunInput; Params: { connectionId: string } }>(
    '/api/connections/:connectionId/runs/stream',
    async (request, reply) => {
      const result = await runService.start(request.params.connectionId, request.body);
      if (!result.ok) {
        const statusCode =
          result.error.code === 'CONNECTION_NOT_FOUND'
            ? 404
            : result.error.code === 'RUN_INPUT_INVALID'
              ? 422
              : 502;
        return reply.code(statusCode).send({ error: result.error });
      }

      const { response, threadId } = result.value;
      await relayStream(request, reply, response, threadId, telemetry);
    },
  );
  app.post<{ Body: CheckpointRunInput; Params: { connectionId: string } }>(
    '/api/connections/:connectionId/checkpoint-runs/stream',
    async (request, reply) => {
      const result = await runService.fromCheckpoint(request.params.connectionId, request.body);
      if (!result.ok) {
        const statusCode =
          result.error.code === 'CONNECTION_NOT_FOUND'
            ? 404
            : result.error.code === 'RUN_INPUT_INVALID'
              ? 422
              : 502;
        return reply.code(statusCode).send({ error: result.error });
      }
      await relayStream(request, reply, result.value.response, result.value.threadId, telemetry);
    },
  );
  app.get<{ Params: { connectionId: string; threadId: string } }>(
    '/api/connections/:connectionId/threads/:threadId/reviews/pending',
    async (request, reply) => {
      const result = await reviewService.getPending(
        request.params.connectionId,
        request.params.threadId,
      );
      if (result.ok) return reply.send({ data: result.value });
      const statusCode =
        result.error.code === 'CONNECTION_NOT_FOUND'
          ? 404
          : result.error.code === 'CAPABILITY_NOT_SUPPORTED'
            ? 409
            : 502;
      return reply.code(statusCode).send({ error: result.error });
    },
  );
  app.post<{ Body: unknown; Params: { connectionId: string; threadId: string } }>(
    '/api/connections/:connectionId/threads/:threadId/review-responses/stream',
    async (request, reply) => {
      const result = await reviewService.submit(
        request.params.connectionId,
        request.params.threadId,
        request.body,
      );
      if (!result.ok) {
        const statusCode =
          result.error.code === 'CONNECTION_NOT_FOUND'
            ? 404
            : result.error.code === 'REVIEW_INPUT_INVALID'
              ? 422
              : result.error.code === 'REVIEW_STALE' ||
                  result.error.code === 'REVIEW_ALREADY_HANDLED' ||
                  result.error.code === 'CAPABILITY_NOT_SUPPORTED'
                ? 409
                : 502;
        return reply.code(statusCode).send({ error: result.error });
      }
      await relayStream(request, reply, result.value.response, result.value.threadId, telemetry);
    },
  );
  app.get<{
    Params: { connectionId: string; runId: string; threadId: string };
    Querystring: { lastEventId?: string };
  }>(
    '/api/connections/:connectionId/threads/:threadId/runs/:runId/stream',
    async (request, reply) => {
      const result = await runService.resume(
        request.params.connectionId,
        request.params.threadId,
        request.params.runId,
        request.query.lastEventId ?? '-1',
      );
      if (!result.ok) {
        return reply.code(result.error.code === 'CONNECTION_NOT_FOUND' ? 404 : 502).send({
          error: result.error,
        });
      }
      telemetry.record('stream.reconnected', {
        runId: request.params.runId,
        threadId: request.params.threadId,
      });
      await relayStream(request, reply, result.value.response, result.value.threadId, telemetry);
    },
  );
  app.post<{
    Params: { connectionId: string; runId: string; threadId: string };
  }>(
    '/api/connections/:connectionId/threads/:threadId/runs/:runId/cancel',
    async (request, reply) => {
      const result = await runService.cancel(
        request.params.connectionId,
        request.params.threadId,
        request.params.runId,
      );
      return result.ok
        ? reply.send({ data: null })
        : reply.code(result.error.code === 'CONNECTION_NOT_FOUND' ? 404 : 502).send({
            error: result.error,
          });
    },
  );

  if (dependencies.webDirectory) registerStaticWeb(app, dependencies.webDirectory);

  return app;
}
