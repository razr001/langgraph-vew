import * as z from 'zod';

import type { ConnectionStore } from '../connections/connection-store.js';

const runInputSchema = z.object({
  assistantId: z.string().trim().min(1).max(256),
  input: z.unknown(),
  threadId: z.uuid().optional(),
});
const threadSchema = z.object({ thread_id: z.string().min(1) });

export interface RunInput {
  readonly assistantId: string;
  readonly input: unknown;
  readonly threadId?: string | undefined;
}

interface UpstreamRequest {
  readonly authorization?: string | undefined;
  readonly method: 'GET' | 'POST';
  readonly body?: unknown;
  readonly lastEventId?: string | undefined;
}

interface RunServiceDependencies {
  readonly connectionStore: ConnectionStore;
  readonly requestJson: (url: string, init: UpstreamRequest) => Promise<unknown>;
  readonly requestStream: (url: string, init: UpstreamRequest) => Promise<Response>;
}

export type RunErrorCode =
  | 'CONNECTION_NOT_FOUND'
  | 'RUN_INPUT_INVALID'
  | 'UPSTREAM_CONTRACT_INVALID'
  | 'UPSTREAM_UNREACHABLE';

export type StartRunResult =
  | {
      readonly ok: true;
      readonly value: { readonly threadId: string; readonly response: Response };
    }
  | {
      readonly ok: false;
      readonly error: { readonly code: RunErrorCode; readonly recoverable: true };
    };

export function createRunService(dependencies: RunServiceDependencies) {
  return {
    async start(connectionId: string, input: RunInput): Promise<StartRunResult> {
      const connection = dependencies.connectionStore.get(connectionId);
      if (!connection) {
        return { ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } };
      }
      const parsed = runInputSchema.safeParse(input);
      if (!parsed.success) {
        return { ok: false, error: { code: 'RUN_INPUT_INVALID', recoverable: true } };
      }

      const authorization = connection.credential ? `Bearer ${connection.credential}` : undefined;
      try {
        let threadId = parsed.data.threadId;
        if (!threadId) {
          const threadPayload = await dependencies.requestJson(
            `${connection.summary.baseUrl}/threads`,
            { method: 'POST', authorization, body: {} },
          );
          const thread = threadSchema.safeParse(threadPayload);
          if (!thread.success) {
            return {
              ok: false,
              error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
            };
          }
          threadId = thread.data.thread_id;
        }

        const response = await dependencies.requestStream(
          `${connection.summary.baseUrl}/threads/${encodeURIComponent(threadId)}/runs/stream`,
          {
            method: 'POST',
            authorization,
            body: {
              assistant_id: parsed.data.assistantId,
              input: parsed.data.input,
              stream_mode: ['events', 'updates'],
              stream_resumable: true,
              on_disconnect: 'cancel',
            },
          },
        );
        if (!response.ok || !response.body) {
          return { ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } };
        }
        return { ok: true, value: { threadId, response } };
      } catch {
        return { ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } };
      }
    },
    async resume(
      connectionId: string,
      threadId: string,
      runId: string,
      lastEventId: string,
    ): Promise<StartRunResult> {
      const connection = dependencies.connectionStore.get(connectionId);
      if (!connection) {
        return { ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } };
      }
      try {
        const response = await dependencies.requestStream(
          `${connection.summary.baseUrl}/threads/${encodeURIComponent(threadId)}/runs/${encodeURIComponent(runId)}/stream`,
          {
            method: 'GET',
            authorization: connection.credential ? `Bearer ${connection.credential}` : undefined,
            lastEventId,
          },
        );
        if (!response.ok || !response.body) {
          return { ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } };
        }
        return { ok: true, value: { threadId, response } };
      } catch {
        return { ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } };
      }
    },
    async cancel(
      connectionId: string,
      threadId: string,
      runId: string,
    ): Promise<
      | { readonly ok: true; readonly value: undefined }
      | {
          readonly ok: false;
          readonly error: { readonly code: RunErrorCode; readonly recoverable: true };
        }
    > {
      const connection = dependencies.connectionStore.get(connectionId);
      if (!connection) {
        return { ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } };
      }
      try {
        await dependencies.requestJson(
          `${connection.summary.baseUrl}/threads/${encodeURIComponent(threadId)}/runs/${encodeURIComponent(runId)}/cancel?action=interrupt&wait=true`,
          {
            method: 'POST',
            authorization: connection.credential ? `Bearer ${connection.credential}` : undefined,
          },
        );
        return { ok: true, value: undefined };
      } catch {
        return { ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } };
      }
    },
  };
}

export type RunService = ReturnType<typeof createRunService>;
