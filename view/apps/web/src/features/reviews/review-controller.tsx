import type { DebuggerEvent, DebuggerStatus } from '@langgraph-view/debugger-core';
import { Button } from '@langgraph-view/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as z from 'zod';

import { createRunEventMapper, parseSseFrames } from '../runs/run-stream.js';
import { ReviewPanel } from './review-panel.js';
import type { PendingReviewSnapshot, ReviewResponse } from './review-decisions.js';

const decisionTypeSchema = z.enum(['approve', 'edit', 'reject', 'respond']);
const reviewErrorCodes = new Set([
  'REVIEW_ALREADY_HANDLED',
  'REVIEW_DECISION_INVALID',
  'REVIEW_INCOMPLETE',
  'REVIEW_INPUT_INVALID',
  'REVIEW_JSON_INVALID',
  'REVIEW_STALE',
  'UPSTREAM_UNREACHABLE',
]);
const pendingSnapshotSchema = z.object({
  checkpointId: z.string(),
  interrupts: z.array(
    z.object({
      interruptId: z.string().optional(),
      value: z.unknown(),
      namespace: z.array(z.string()),
      resumable: z.boolean().optional(),
      when: z.string().optional(),
      taskId: z.string().optional(),
      nodeId: z.string(),
      hitl: z
        .object({
          actions: z.array(
            z.object({
              name: z.string(),
              arguments: z.record(z.string(), z.unknown()),
              allowedDecisions: z.array(decisionTypeSchema),
            }),
          ),
        })
        .optional(),
    }),
  ),
});

async function readSnapshot(url: string): Promise<PendingReviewSnapshot> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('UPSTREAM_UNREACHABLE');
  const payload: unknown = await response.json();
  return pendingSnapshotSchema.parse((payload as { data?: unknown }).data);
}

async function consumeReviewStream(
  response: Response,
  threadId: string,
  initialSequence: number,
  onEvent: (event: DebuggerEvent) => void,
): Promise<void> {
  if (!response.body) throw new Error('UPSTREAM_UNREACHABLE');
  const mapper = createRunEventMapper(threadId, initialSequence);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let remainder = '';
  let terminal = false;
  let chunk: ReadableStreamReadResult<Uint8Array>;
  do {
    chunk = await reader.read();
    const parsed = parseSseFrames(
      remainder + decoder.decode(chunk.value, { stream: !chunk.done }) + (chunk.done ? '\n\n' : ''),
    );
    remainder = parsed.remainder;
    for (const frame of parsed.frames) {
      const event = mapper.map(frame);
      if (!event) continue;
      onEvent(event);
      terminal =
        event.type === 'run.completed' ||
        event.type === 'run.failed' ||
        event.type === 'run.interrupted';
    }
  } while (!chunk.done);
  if (!terminal) onEvent(mapper.complete());
}

function errorCodeFrom(responseBody: unknown): string {
  if (typeof responseBody !== 'object' || responseBody === null) return 'UPSTREAM_UNREACHABLE';
  const error = (responseBody as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return 'UPSTREAM_UNREACHABLE';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && reviewErrorCodes.has(code)
    ? code
    : 'UPSTREAM_UNREACHABLE';
}

export function ReviewController({
  assistantId,
  connectionId,
  debuggerCursor,
  debuggerStatus,
  onEvent,
  threadId,
}: {
  readonly assistantId: string;
  readonly connectionId: string;
  readonly debuggerCursor: number;
  readonly debuggerStatus: DebuggerStatus;
  readonly onEvent: (event: DebuggerEvent) => void;
  readonly threadId: string;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [errorCode, setErrorCode] = useState<string>();
  const [submitted, setSubmitted] = useState(false);
  const mounted = useRef(true);
  const submitting = useRef(false);
  const streamController = useRef<AbortController | null>(null);
  const pendingUrl = `/api/connections/${connectionId}/threads/${threadId}/reviews/pending`;
  const queryKey = ['pending-reviews', connectionId, threadId] as const;
  const pending = useQuery({
    queryKey,
    queryFn: () => readSnapshot(pendingUrl),
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      streamController.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (debuggerStatus === 'interrupted') {
      void queryClient.invalidateQueries({
        queryKey: ['pending-reviews', connectionId, threadId],
      });
    }
  }, [connectionId, debuggerStatus, queryClient, threadId]);

  useEffect(() => {
    submitting.current = false;
    if (pending.data?.interrupts.length) setSubmitted(false);
  }, [pending.data?.checkpointId]);

  const submission = useMutation({
    mutationFn: async (responses: readonly ReviewResponse[]) => {
      const controller = new AbortController();
      streamController.current = controller;
      const response = await fetch(
        `/api/connections/${connectionId}/threads/${threadId}/review-responses/stream`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            assistantId,
            checkpointId: pending.data?.checkpointId,
            idempotencyKey: crypto.randomUUID(),
            responses,
          }),
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => undefined);
        throw new Error(errorCodeFrom(body));
      }
      await consumeReviewStream(response, threadId, debuggerCursor, (event) => {
        if (mounted.current) onEvent(event);
      });
    },
    onMutate: () => {
      setErrorCode(undefined);
    },
    onError: (error) => {
      if (!mounted.current) return;
      submitting.current = false;
      setErrorCode(error instanceof Error ? error.message : 'UPSTREAM_UNREACHABLE');
      void queryClient.invalidateQueries({ queryKey });
    },
    onSuccess: () => {
      if (!mounted.current) return;
      setSubmitted(true);
      void queryClient.invalidateQueries({ queryKey });
    },
    onSettled: () => {
      streamController.current = null;
    },
  });

  if (pending.isError) {
    return (
      <section className="space-y-3 border-t bg-card p-4">
        <p className="text-xs text-red-600" role="alert">
          {t('review.error.UPSTREAM_UNREACHABLE')}
        </p>
        <Button
          onClick={() => {
            void pending.refetch();
          }}
          size="sm"
          variant="outline"
        >
          {t('review.retry')}
        </Button>
      </section>
    );
  }
  if (!pending.data || pending.data.interrupts.length === 0) {
    return submitted ? (
      <p className="border-t bg-card p-4 text-xs text-emerald-700" role="status">
        {t('review.success')}
      </p>
    ) : null;
  }
  return (
    <ReviewPanel
      errorCode={errorCode}
      isSubmitting={submission.isPending}
      key={pending.data.checkpointId}
      onSubmit={(responses) => {
        if (submitting.current) return;
        submitting.current = true;
        submission.mutate(responses);
      }}
      snapshot={pending.data}
    />
  );
}
