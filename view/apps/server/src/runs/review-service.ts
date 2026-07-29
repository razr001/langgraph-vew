import {
  normalizeHitlRequest,
  parseThreadState,
  type HitlAction,
  type HitlRequest,
  type LangGraphInterrupt,
} from '@langgraph-view/langgraph-client';
import * as z from 'zod';

import type { ConnectionStore } from '../connections/connection-store.js';
import type {
  JsonRequester,
  requestStream as requestStreamType,
} from '../connections/upstream-transport.js';
import type { Telemetry } from '../observability/telemetry.js';

const MAX_JSON_DEPTH = 20;
const MAX_REVIEW_BYTES = 15 * 1024;
const MAX_REVIEW_RESPONSES = 50;
const MAX_FEEDBACK_LENGTH = 4_000;
const MAX_TRACKED_SUBMISSIONS = 1_000;

const editedActionSchema = z.object({
  name: z.string().trim().min(1).max(256),
  arguments: z.record(z.string(), z.unknown()),
});
const decisionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('approve') }),
  z.object({ type: z.literal('edit'), editedAction: editedActionSchema }),
  z.object({
    type: z.literal('reject'),
    message: z.string().trim().min(1).max(MAX_FEEDBACK_LENGTH),
  }),
  z.object({
    type: z.literal('respond'),
    message: z.string().trim().min(1).max(MAX_FEEDBACK_LENGTH),
  }),
]);
const reviewResponseSchema = z.object({
  interruptId: z.string().trim().min(1).max(512).optional(),
  response: z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('hitl'),
      decisions: z.array(decisionSchema).min(1).max(MAX_REVIEW_RESPONSES),
    }),
    z.object({ kind: z.literal('generic'), value: z.unknown() }),
  ]),
});
const reviewSubmissionSchema = z.object({
  assistantId: z.string().trim().min(1).max(256),
  checkpointId: z.string().trim().min(1).max(512),
  idempotencyKey: z.uuid(),
  responses: z.array(reviewResponseSchema).min(1).max(MAX_REVIEW_RESPONSES),
});

type RequestStreamer = typeof requestStreamType;
type ReviewSubmission = z.infer<typeof reviewSubmissionSchema>;
type ReviewDecision = z.infer<typeof decisionSchema>;
type ReviewResponse = z.infer<typeof reviewResponseSchema>;

export interface PendingReviewInterrupt {
  readonly interruptId?: string | undefined;
  readonly value: unknown;
  readonly namespace: readonly string[];
  readonly resumable?: boolean | undefined;
  readonly when?: string | undefined;
  readonly taskId?: string | undefined;
  readonly nodeId: string;
  readonly hitl?: HitlRequest | undefined;
}

export interface PendingReviewSnapshot {
  readonly checkpointId: string;
  readonly interrupts: readonly PendingReviewInterrupt[];
}

export type ReviewErrorCode =
  | 'CAPABILITY_NOT_SUPPORTED'
  | 'CONNECTION_NOT_FOUND'
  | 'REVIEW_ALREADY_HANDLED'
  | 'REVIEW_INPUT_INVALID'
  | 'REVIEW_STALE'
  | 'UPSTREAM_CONTRACT_INVALID'
  | 'UPSTREAM_UNREACHABLE';

type ReviewResult<Value> =
  | { readonly ok: true; readonly value: Value }
  | {
      readonly ok: false;
      readonly error: { readonly code: ReviewErrorCode; readonly recoverable: true };
    };

function failure(code: ReviewErrorCode): ReviewResult<never> {
  return { ok: false, error: { code, recoverable: true } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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
    return new TextEncoder().encode(JSON.stringify(value)).byteLength <= MAX_REVIEW_BYTES;
  } catch {
    return false;
  }
}

function toPendingInterrupt(
  interrupt: LangGraphInterrupt,
  nodeId: string,
  taskId?: string,
): PendingReviewInterrupt {
  return {
    interruptId: interrupt.interruptId,
    value: interrupt.value,
    namespace: interrupt.namespace,
    resumable: interrupt.resumable,
    when: interrupt.when,
    taskId,
    nodeId,
    hitl: normalizeHitlRequest(interrupt.value),
  };
}

function validateDecision(decision: ReviewDecision, action: HitlAction): boolean {
  if (!action.allowedDecisions.includes(decision.type)) return false;
  return decision.type !== 'edit' || decision.editedAction.name === action.name;
}

function validateResponse(response: ReviewResponse, pending: PendingReviewInterrupt): boolean {
  if (pending.resumable === false) return false;
  if (!pending.hitl) return response.response.kind === 'generic';
  if (
    response.response.kind !== 'hitl' ||
    response.response.decisions.length !== pending.hitl.actions.length
  ) {
    return false;
  }
  return response.response.decisions.every((decision, index) => {
    const action = pending.hitl?.actions[index];
    return action !== undefined && validateDecision(decision, action);
  });
}

function serializeHitlDecision(decision: ReviewDecision, camelCase: boolean): unknown {
  if (decision.type === 'approve') return decision;
  if (decision.type === 'edit') {
    const editedAction = {
      name: decision.editedAction.name,
      args: decision.editedAction.arguments,
    };
    return camelCase
      ? { type: decision.type, editedAction }
      : { type: decision.type, edited_action: editedAction };
  }
  return { type: decision.type, message: decision.message };
}

function responseValue(response: ReviewResponse, pending: PendingReviewInterrupt): unknown {
  if (response.response.kind === 'generic') return response.response.value;
  const camelCase = isRecord(pending.value) && 'actionRequests' in pending.value;
  return {
    decisions: response.response.decisions.map((decision) =>
      serializeHitlDecision(decision, camelCase),
    ),
  };
}

function pairResponses(
  responses: readonly ReviewResponse[],
  pending: readonly PendingReviewInterrupt[],
):
  | readonly { readonly pending: PendingReviewInterrupt; readonly response: ReviewResponse }[]
  | undefined {
  if (responses.length !== pending.length) return undefined;
  if (pending.length === 1) {
    const onlyPending = pending[0];
    const onlyResponse = responses[0];
    if (
      !onlyPending ||
      !onlyResponse ||
      (onlyResponse.interruptId !== undefined &&
        onlyResponse.interruptId !== onlyPending.interruptId)
    ) {
      return undefined;
    }
    return [{ pending: onlyPending, response: onlyResponse }];
  }

  const pendingById = new Map<string, PendingReviewInterrupt>();
  for (const interrupt of pending) {
    if (!interrupt.interruptId || pendingById.has(interrupt.interruptId)) return undefined;
    pendingById.set(interrupt.interruptId, interrupt);
  }
  const seen = new Set<string>();
  const pairs = responses.flatMap((response) => {
    if (!response.interruptId || seen.has(response.interruptId)) return [];
    const interrupt = pendingById.get(response.interruptId);
    if (!interrupt) return [];
    seen.add(response.interruptId);
    return [{ pending: interrupt, response }];
  });
  return pairs.length === pending.length ? pairs : undefined;
}

function rememberBounded(set: Set<string>, value: string) {
  set.add(value);
  if (set.size > MAX_TRACKED_SUBMISSIONS) {
    const oldest = set.values().next().value;
    if (oldest) set.delete(oldest);
  }
}

export function createReviewService(dependencies: {
  readonly connectionStore: ConnectionStore;
  readonly requestJson: JsonRequester;
  readonly requestStream: RequestStreamer;
  readonly telemetry: Telemetry;
}) {
  const activeCheckpoints = new Set<string>();
  const handledCheckpoints = new Set<string>();
  const handledIdempotencyKeys = new Set<string>();

  async function getPending(
    connectionId: string,
    threadId: string,
  ): Promise<ReviewResult<PendingReviewSnapshot>> {
    const connection = dependencies.connectionStore.get(connectionId);
    if (!connection) return failure('CONNECTION_NOT_FOUND');
    if (!connection.summary.capabilities.resume.supported) {
      return failure('CAPABILITY_NOT_SUPPORTED');
    }
    try {
      const payload = await dependencies.requestJson(
        `${connection.summary.baseUrl}/threads/${encodeURIComponent(threadId)}/state`,
        {
          authorization: connection.credential ? `Bearer ${connection.credential}` : undefined,
        },
      );
      const state = parseThreadState(payload);
      if (!state.ok || !state.value.checkpoint.checkpointId) {
        return failure('UPSTREAM_CONTRACT_INVALID');
      }
      const taskInterrupts = state.value.tasks.flatMap((task) =>
        task.interrupts.map((interrupt) =>
          toPendingInterrupt(interrupt, task.nodeName ?? '__interrupt__', task.taskId),
        ),
      );
      const interrupts =
        taskInterrupts.length > 0
          ? taskInterrupts
          : state.value.interrupts.map((interrupt) =>
              toPendingInterrupt(interrupt, state.value.nextNodeIds[0] ?? '__interrupt__'),
            );
      return {
        ok: true,
        value: {
          checkpointId: state.value.checkpoint.checkpointId,
          interrupts,
        },
      };
    } catch {
      return failure('UPSTREAM_UNREACHABLE');
    }
  }

  return {
    getPending,
    async submit(
      connectionId: string,
      threadId: string,
      input: unknown,
    ): Promise<ReviewResult<{ readonly threadId: string; readonly response: Response }>> {
      const parsed = reviewSubmissionSchema.safeParse(input);
      if (!parsed.success || !hasBoundedSerialization(parsed.data)) {
        return failure('REVIEW_INPUT_INVALID');
      }
      const connection = dependencies.connectionStore.get(connectionId);
      if (!connection) return failure('CONNECTION_NOT_FOUND');
      if (!connection.summary.capabilities.resume.supported) {
        return failure('CAPABILITY_NOT_SUPPORTED');
      }

      const checkpointKey = `${connectionId}:${threadId}:${parsed.data.checkpointId}`;
      const idempotencyKey = `${connectionId}:${threadId}:${parsed.data.idempotencyKey}`;
      if (
        handledIdempotencyKeys.has(idempotencyKey) ||
        handledCheckpoints.has(checkpointKey) ||
        activeCheckpoints.has(checkpointKey)
      ) {
        return failure('REVIEW_ALREADY_HANDLED');
      }

      const snapshot = await getPending(connectionId, threadId);
      if (
        !snapshot.ok ||
        snapshot.value.checkpointId !== parsed.data.checkpointId ||
        snapshot.value.interrupts.length === 0
      ) {
        return snapshot.ok ? failure('REVIEW_STALE') : snapshot;
      }
      const pairs = pairResponses(parsed.data.responses, snapshot.value.interrupts);
      if (!pairs || pairs.some(({ pending, response }) => !validateResponse(response, pending))) {
        return failure('REVIEW_INPUT_INVALID');
      }
      if (activeCheckpoints.has(checkpointKey) || handledCheckpoints.has(checkpointKey)) {
        return failure('REVIEW_ALREADY_HANDLED');
      }

      activeCheckpoints.add(checkpointKey);
      const values = pairs.map(({ pending, response }) => ({
        interruptId: pending.interruptId,
        value: responseValue(response, pending),
      }));
      const resume =
        values.length === 1
          ? values[0]?.value
          : Object.fromEntries(
              values.flatMap(({ interruptId, value }) =>
                interruptId ? [[interruptId, value] as const] : [],
              ),
            );
      const decisionTypes = pairs.flatMap(({ response }) =>
        response.response.kind === 'hitl'
          ? response.response.decisions.map((decision) => decision.type)
          : ['generic'],
      );
      dependencies.telemetry.record('review.submitted', {
        checkpointId: parsed.data.checkpointId,
        decisionCount: decisionTypes.length,
        decisionTypes: decisionTypes.join(','),
        interruptCount: pairs.length,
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
              checkpoint: { checkpoint_id: parsed.data.checkpointId },
              command: { resume },
              stream_mode: ['events', 'updates'],
              stream_resumable: true,
              on_disconnect: 'cancel',
            },
          },
        );
        if (!response.ok || !response.body) {
          return failure(response.status === 409 ? 'REVIEW_STALE' : 'UPSTREAM_UNREACHABLE');
        }
        rememberBounded(handledCheckpoints, checkpointKey);
        rememberBounded(handledIdempotencyKeys, idempotencyKey);
        dependencies.telemetry.record('review.accepted', {
          checkpointId: parsed.data.checkpointId,
          interruptCount: pairs.length,
          threadId,
        });
        return { ok: true, value: { response, threadId } };
      } catch {
        return failure('UPSTREAM_UNREACHABLE');
      } finally {
        activeCheckpoints.delete(checkpointKey);
      }
    },
  };
}

export type ReviewService = ReturnType<typeof createReviewService>;
export type ReviewSubmissionInput = ReviewSubmission;
