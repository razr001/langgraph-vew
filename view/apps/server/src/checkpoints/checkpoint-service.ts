import { parseThreadState } from '@langgraph-view/langgraph-client';
import * as z from 'zod';

import type { ConnectionStore } from '../connections/connection-store.js';
import type { JsonRequester } from '../connections/upstream-transport.js';

const historySchema = z.array(z.unknown());

export interface CheckpointSummary {
  readonly checkpointId: string;
  readonly parentCheckpointId?: string | undefined;
  readonly createdAt: string;
  readonly values: unknown;
}

type CheckpointResult =
  | { readonly ok: true; readonly value: readonly CheckpointSummary[] }
  | {
      readonly ok: false;
      readonly error: {
        readonly code:
          'CONNECTION_NOT_FOUND' | 'UPSTREAM_CONTRACT_INVALID' | 'UPSTREAM_UNREACHABLE';
        readonly recoverable: true;
      };
    };

export function createCheckpointService(dependencies: {
  readonly connectionStore: ConnectionStore;
  readonly requestJson: JsonRequester;
}) {
  return {
    async list(connectionId: string, threadId: string): Promise<CheckpointResult> {
      const connection = dependencies.connectionStore.get(connectionId);
      if (!connection) {
        return { ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } };
      }
      try {
        const payload = await dependencies.requestJson(
          `${connection.summary.baseUrl}/threads/${encodeURIComponent(threadId)}/history?limit=100`,
          {
            authorization: connection.credential ? `Bearer ${connection.credential}` : undefined,
          },
        );
        const history = historySchema.safeParse(payload);
        if (!history.success) {
          return {
            ok: false,
            error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
          };
        }
        const states = history.data.map(parseThreadState);
        if (states.some((state) => !state.ok)) {
          return {
            ok: false,
            error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
          };
        }
        return {
          ok: true,
          value: states.flatMap((state) => {
            if (!state.ok || !state.value.checkpoint.checkpointId) return [];
            return [
              {
                checkpointId: state.value.checkpoint.checkpointId,
                parentCheckpointId: state.value.parentCheckpoint?.checkpointId,
                createdAt: state.value.createdAt,
                values: state.value.values,
              },
            ];
          }),
        };
      } catch {
        return { ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } };
      }
    },
  };
}

export type CheckpointService = ReturnType<typeof createCheckpointService>;
