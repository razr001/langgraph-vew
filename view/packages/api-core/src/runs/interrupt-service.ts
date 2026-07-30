import {
  parseThreadState,
  type Checkpoint,
  type LangGraphInterrupt,
} from '@langgraph-view/langgraph-client';
import * as z from 'zod';

import type { ConnectionStore, StoredConnection } from '../connections/connection-store.js';
import type {
  JsonRequester,
  requestStream as requestStreamType,
} from '../connections/upstream-transport.js';
import type { Telemetry } from '../observability/telemetry.js';
import {
  dedupeNodeNames,
  interruptParams,
  nodeNamesSchema,
  streamModeFor,
} from './run-params.js';

const MAX_JSON_DEPTH = 20;
const MAX_RESUME_BYTES = 15 * 1024;
const MAX_RESUME_VALUES = 50;
const MAX_TRACKED_RESUMES = 1_000;

const resumeInputSchema = z.object({
  assistantId: z.string().trim().min(1).max(256),
  checkpointId: z.string().trim().min(1).max(512),
  idempotencyKey: z.uuid(),
  interruptBefore: nodeNamesSchema,
  interruptAfter: nodeNamesSchema,
  values: z
    .array(
      z.object({
        interruptId: z.string().trim().min(1).max(512).optional(),
        value: z.unknown(),
      }),
    )
    .min(1)
    .max(MAX_RESUME_VALUES),
});

export type InterruptErrorCode =
  | 'CAPABILITY_NOT_SUPPORTED'
  | 'CONNECTION_NOT_FOUND'
  | 'INTERRUPT_ALREADY_RESUMED'
  | 'INTERRUPT_INPUT_INVALID'
  | 'INTERRUPT_STALE'
  | 'UPSTREAM_CONTRACT_INVALID'
  | 'UPSTREAM_UNREACHABLE';

type InterruptResult<Value> =
  | { readonly ok: true; readonly value: Value }
  | {
      readonly ok: false;
      readonly error: { readonly code: InterruptErrorCode; readonly recoverable: true };
    };

function failure(code: InterruptErrorCode): InterruptResult<never> {
  return { ok: false, error: { code, recoverable: true } };
}

function isBoundedJson(value: unknown, depth = 0, seen = new WeakSet<object>()): boolean {
  if (depth > MAX_JSON_DEPTH) return false;
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  ) {
    return true;
  }
  if (typeof value !== 'object' || seen.has(value)) return false;
  seen.add(value);
  const children = Array.isArray(value) ? value : Object.values(value);
  return children.every((child) => isBoundedJson(child, depth + 1, seen));
}

function hasBoundedSerialization(value: unknown): boolean {
  if (!isBoundedJson(value)) return false;
  try {
    return new TextEncoder().encode(JSON.stringify(value)).byteLength <= MAX_RESUME_BYTES;
  } catch {
    return false;
  }
}

function serializeCheckpoint(checkpoint: Checkpoint): Record<string, unknown> {
  return {
    ...(checkpoint.threadId === undefined ? {} : { thread_id: checkpoint.threadId }),
    ...(checkpoint.namespace === undefined ? {} : { checkpoint_ns: checkpoint.namespace }),
    ...(checkpoint.checkpointId === undefined ? {} : { checkpoint_id: checkpoint.checkpointId }),
    ...(checkpoint.map === undefined ? {} : { checkpoint_map: checkpoint.map }),
  };
}

function pendingInterrupts(state: {
  readonly tasks: readonly { readonly interrupts: readonly LangGraphInterrupt[] }[];
  readonly interrupts: readonly LangGraphInterrupt[];
}) {
  const taskInterrupts = state.tasks.flatMap((task) => task.interrupts);
  return taskInterrupts.length > 0 ? taskInterrupts : state.interrupts;
}

function createResumeCommand(
  values: z.infer<typeof resumeInputSchema>['values'],
  pending: readonly LangGraphInterrupt[],
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
  if (values.length !== pending.length) return { ok: false };
  if (pending.length === 1) {
    const value = values[0];
    const interrupt = pending[0];
    if (
      !value ||
      !interrupt ||
      (value.interruptId !== undefined && value.interruptId !== interrupt.interruptId)
    ) {
      return { ok: false };
    }
    return { ok: true, value: value.value };
  }
  const pendingIds = new Set(pending.flatMap((interrupt) => interrupt.interruptId ?? []));
  if (pendingIds.size !== pending.length) return { ok: false };
  const submittedIds = new Set(values.flatMap((value) => value.interruptId ?? []));
  if (
    submittedIds.size !== values.length ||
    ![...submittedIds].every((interruptId) => pendingIds.has(interruptId))
  ) {
    return { ok: false };
  }
  const entries = values.flatMap((value) =>
    value.interruptId ? [[value.interruptId, value.value] as const] : [],
  );
  return { ok: true, value: Object.fromEntries(entries) };
}

function rememberBounded(set: Set<string>, value: string) {
  set.add(value);
  if (set.size > MAX_TRACKED_RESUMES) {
    const oldest = set.values().next().value;
    if (oldest) set.delete(oldest);
  }
}

export function createInterruptService(dependencies: {
  readonly connectionStore: ConnectionStore;
  readonly requestJson: JsonRequester;
  readonly requestStream: typeof requestStreamType;
  readonly telemetry: Telemetry;
}) {
  const active = new Set<string>();
  const handled = new Set<string>();
  const idempotencyKeys = new Set<string>();

  async function readState(connection: StoredConnection, threadId: string) {
    try {
      const payload = await dependencies.requestJson(
        `${connection.summary.baseUrl}/threads/${encodeURIComponent(threadId)}/state`,
        {
          authorization: connection.credential ? `Bearer ${connection.credential}` : undefined,
        },
      );
      const state = parseThreadState(payload);
      return state.ok ? state : failure('UPSTREAM_CONTRACT_INVALID');
    } catch {
      return failure('UPSTREAM_UNREACHABLE');
    }
  }

  return {
    async resume(
      connectionId: string,
      threadId: string,
      input: unknown,
    ): Promise<InterruptResult<{ readonly threadId: string; readonly response: Response }>> {
      const parsed = resumeInputSchema.safeParse(input);
      if (!parsed.success || !hasBoundedSerialization(parsed.data)) {
        return failure('INTERRUPT_INPUT_INVALID');
      }
      const connection = dependencies.connectionStore.get(connectionId);
      if (!connection) return failure('CONNECTION_NOT_FOUND');
      if (!connection.summary.capabilities.resume.supported) {
        return failure('CAPABILITY_NOT_SUPPORTED');
      }
      const checkpointKey = `${connectionId}:${threadId}:${parsed.data.checkpointId}`;
      const idempotencyKey = `${connectionId}:${threadId}:${parsed.data.idempotencyKey}`;
      if (
        active.has(checkpointKey) ||
        handled.has(checkpointKey) ||
        idempotencyKeys.has(idempotencyKey)
      ) {
        return failure('INTERRUPT_ALREADY_RESUMED');
      }
      const state = await readState(connection, threadId);
      if (!state.ok) return state;
      if (state.value.checkpoint.checkpointId !== parsed.data.checkpointId) {
        return failure('INTERRUPT_STALE');
      }
      const command = createResumeCommand(parsed.data.values, pendingInterrupts(state.value));
      if (!command.ok) return failure('INTERRUPT_INPUT_INVALID');
      const interruptBefore = dedupeNodeNames(parsed.data.interruptBefore);
      const interruptAfter = dedupeNodeNames(parsed.data.interruptAfter);
      const hasCheckpointInterrupt = interruptBefore.length > 0 || interruptAfter.length > 0;

      active.add(checkpointKey);
      dependencies.telemetry.record('interrupt.resume.submitted', {
        checkpointId: parsed.data.checkpointId,
        interruptCount: parsed.data.values.length,
        threadId,
      });
      try {
        const response = await dependencies.requestStream(
          `${connection.summary.baseUrl}/threads/${encodeURIComponent(threadId)}/runs/stream`,
          {
            method: 'POST',
            authorization: connection.credential ? `Bearer ${connection.credential}` : undefined,
            body: {
              assistant_id: parsed.data.assistantId,
              checkpoint: serializeCheckpoint(state.value.checkpoint),
              command: { resume: command.value },
              ...interruptParams(interruptBefore, interruptAfter),
              stream_mode: streamModeFor(hasCheckpointInterrupt),
              stream_resumable: true,
              on_disconnect: 'cancel',
            },
          },
        );
        if (!response.ok || !response.body) {
          return failure(response.status === 409 ? 'INTERRUPT_STALE' : 'UPSTREAM_UNREACHABLE');
        }
        rememberBounded(handled, checkpointKey);
        rememberBounded(idempotencyKeys, idempotencyKey);
        dependencies.telemetry.record('interrupt.resume.accepted', {
          checkpointId: parsed.data.checkpointId,
          interruptCount: parsed.data.values.length,
          threadId,
        });
        return { ok: true, value: { response, threadId } };
      } catch {
        return failure('UPSTREAM_UNREACHABLE');
      } finally {
        active.delete(checkpointKey);
      }
    },
  };
}

export type InterruptService = ReturnType<typeof createInterruptService>;
