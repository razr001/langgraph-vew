import { parseThreadState, type ThreadTask } from '@langgraph-view/langgraph-client';
import * as z from 'zod';

import type { ConnectionStore } from '../connections/connection-store.js';
import type { JsonRequester } from '../connections/upstream-transport.js';

const historySchema = z.array(z.unknown());
const stateValuesSchema = z.record(z.string(), z.unknown());
const stateUpdateSchema = z.union([
  z.object({ checkpoint: z.object({ checkpoint_id: z.string().min(1) }) }),
  z.object({ checkpoint_id: z.string().min(1) }),
]);
const threadCopySchema = z.object({ thread_id: z.string().min(1) });

export interface CheckpointSummary {
  readonly checkpointId: string;
  readonly parentCheckpointId?: string | undefined;
  readonly createdAt: string;
  readonly values: unknown;
  readonly nextNodeIds: readonly string[];
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly tasks: readonly ThreadTask[];
}

type CheckpointResult<Value> =
  | { readonly ok: true; readonly value: Value }
  | {
      readonly ok: false;
      readonly error: {
        readonly code:
          | 'CAPABILITY_NOT_SUPPORTED'
          | 'CONNECTION_NOT_FOUND'
          | 'STATE_INPUT_INVALID'
          | 'UPSTREAM_CONTRACT_INVALID'
          | 'UPSTREAM_UNREACHABLE';
        readonly recoverable: true;
      };
    };

export function createCheckpointService(dependencies: {
  readonly connectionStore: ConnectionStore;
  readonly requestJson: JsonRequester;
}) {
  return {
    async list(
      connectionId: string,
      threadId: string,
    ): Promise<CheckpointResult<readonly CheckpointSummary[]>> {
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
                nextNodeIds: state.value.nextNodeIds,
                metadata: state.value.metadata,
                tasks: state.value.tasks,
              },
            ];
          }),
        };
      } catch {
        return { ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } };
      }
    },
    async update(
      connectionId: string,
      threadId: string,
      checkpointId: string,
      values: unknown,
    ): Promise<CheckpointResult<{ readonly checkpointId: string; readonly threadId: string }>> {
      const connection = dependencies.connectionStore.get(connectionId);
      if (!connection) {
        return { ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } };
      }
      if (!connection.summary.capabilities.stateUpdate.supported) {
        return {
          ok: false,
          error: { code: 'CAPABILITY_NOT_SUPPORTED', recoverable: true },
        };
      }
      const parsedValues = stateValuesSchema.safeParse(values);
      if (!parsedValues.success || checkpointId.length === 0) {
        return { ok: false, error: { code: 'STATE_INPUT_INVALID', recoverable: true } };
      }
      try {
        const payload = await dependencies.requestJson(
          `${connection.summary.baseUrl}/threads/${encodeURIComponent(threadId)}/state`,
          {
            method: 'POST',
            authorization: connection.credential ? `Bearer ${connection.credential}` : undefined,
            body: {
              checkpoint: { checkpoint_id: checkpointId },
              values: parsedValues.data,
            },
          },
        );
        const result = stateUpdateSchema.safeParse(payload);
        if (!result.success) {
          return {
            ok: false,
            error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
          };
        }
        const nextCheckpointId =
          'checkpoint' in result.data
            ? result.data.checkpoint.checkpoint_id
            : result.data.checkpoint_id;
        return { ok: true, value: { checkpointId: nextCheckpointId, threadId } };
      } catch {
        return { ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } };
      }
    },
    async fork(
      connectionId: string,
      threadId: string,
    ): Promise<CheckpointResult<{ readonly sourceThreadId: string; readonly threadId: string }>> {
      const connection = dependencies.connectionStore.get(connectionId);
      if (!connection) {
        return { ok: false, error: { code: 'CONNECTION_NOT_FOUND', recoverable: true } };
      }
      if (!connection.summary.capabilities.fork.supported) {
        return {
          ok: false,
          error: { code: 'CAPABILITY_NOT_SUPPORTED', recoverable: true },
        };
      }
      try {
        const payload = await dependencies.requestJson(
          `${connection.summary.baseUrl}/threads/${encodeURIComponent(threadId)}/copy`,
          {
            method: 'POST',
            authorization: connection.credential ? `Bearer ${connection.credential}` : undefined,
          },
        );
        const result = threadCopySchema.safeParse(payload);
        return result.success
          ? {
              ok: true,
              value: { sourceThreadId: threadId, threadId: result.data.thread_id },
            }
          : {
              ok: false,
              error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
            };
      } catch {
        return { ok: false, error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } };
      }
    },
  };
}

export type CheckpointService = ReturnType<typeof createCheckpointService>;
