import {
  parseThread,
  parseThreadState,
  type Thread,
  type ThreadState,
} from '@/lib/langgraph-client';
import * as z from 'zod';

import type { ConnectionStore, StoredConnection } from '../connections/connection-store';
import type { JsonRequester } from '../connections/upstream-transport';

type ThreadResult<Value> =
  | { readonly ok: true; readonly value: Value }
  | {
      readonly ok: false;
      readonly error: {
        readonly code:
          'CONNECTION_NOT_FOUND' | 'UPSTREAM_CONTRACT_INVALID' | 'UPSTREAM_UNREACHABLE';
        readonly recoverable: true;
      };
    };

function authorization(connection: StoredConnection): string | undefined {
  return connection.credential ? `Bearer ${connection.credential}` : undefined;
}

export function createThreadService(dependencies: {
  readonly connectionStore: ConnectionStore;
  readonly requestJson: JsonRequester;
}) {
  function connection(connectionId: string): ThreadResult<StoredConnection> {
    const stored = dependencies.connectionStore.get(connectionId);
    return stored
      ? { ok: true, value: stored }
      : {
          ok: false,
          error: { code: 'CONNECTION_NOT_FOUND', recoverable: true },
        };
  }

  return {
    async list(connectionId: string, graphId: string): Promise<ThreadResult<readonly Thread[]>> {
      const stored = connection(connectionId);
      if (!stored.ok) return stored;
      const clientId = dependencies.connectionStore.getClientId(connectionId);
      try {
        const payload = await dependencies.requestJson(
          `${stored.value.summary.baseUrl}/threads/search`,
          {
            authorization: authorization(stored.value),
            method: 'POST',
            body: {
              metadata: {
                graph_id: graphId,
                ...(clientId ? { langgraph_view_client_id: clientId } : {}),
              },
              limit: 100,
              offset: 0,
              sort_by: 'updated_at',
              sort_order: 'desc',
              select: ['thread_id', 'created_at', 'updated_at', 'metadata', 'status'],
            },
          },
        );
        const array = z.array(z.unknown()).safeParse(payload);
        if (!array.success) {
          return {
            ok: false,
            error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
          };
        }
        const threads = array.data.map(parseThread);
        if (threads.some((result) => !result.ok)) {
          return {
            ok: false,
            error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
          };
        }
        return {
          ok: true,
          value: threads.flatMap((result) => (result.ok ? [result.value] : [])),
        };
      } catch {
        return {
          ok: false,
          error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
        };
      }
    },

    async getState(connectionId: string, threadId: string): Promise<ThreadResult<ThreadState>> {
      const stored = connection(connectionId);
      if (!stored.ok) return stored;
      try {
        const payload = await dependencies.requestJson(
          `${stored.value.summary.baseUrl}/threads/${encodeURIComponent(threadId)}/state`,
          { authorization: authorization(stored.value) },
        );
        const state = parseThreadState(payload);
        return state.ok
          ? state
          : {
              ok: false,
              error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
            };
      } catch {
        return {
          ok: false,
          error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
        };
      }
    },
  };
}

export type ThreadService = ReturnType<typeof createThreadService>;
