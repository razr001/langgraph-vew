'use client';

import type { DebuggerEvent } from '@/lib/debugger';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { toInterruptLists, type BreakpointKind } from '../graphs/breakpoint-model';
import { createRunEventMapper, parseSseFrames } from '../runs/run-stream';
import type { InterruptResumeValue, InterruptSnapshot } from './interrupt-model';
import { InterruptPanel } from './interrupt-panel';

const errorCodes = new Set([
  'INTERRUPT_ALREADY_RESUMED',
  'INTERRUPT_INPUT_INVALID',
  'INTERRUPT_STALE',
  'UPSTREAM_UNREACHABLE',
]);

function errorCodeFrom(responseBody: unknown): string {
  if (typeof responseBody !== 'object' || responseBody === null) return 'UPSTREAM_UNREACHABLE';
  const error = (responseBody as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return 'UPSTREAM_UNREACHABLE';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && errorCodes.has(code) ? code : 'UPSTREAM_UNREACHABLE';
}

async function consumeInterruptStream(
  response: Response,
  threadId: string,
  initialSequence: number,
  onEvent: (event: DebuggerEvent) => void,
) {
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

export function InterruptController({
  assistantId,
  connectionId,
  debuggerCursor,
  onEvent,
  registerStreamAborter,
  snapshot,
  threadId,
}: {
  readonly assistantId: string;
  readonly connectionId: string;
  readonly debuggerCursor: number;
  readonly onEvent: (event: DebuggerEvent) => void;
  readonly registerStreamAborter?: ((abort: () => void) => () => void) | undefined;
  readonly snapshot: InterruptSnapshot;
  readonly threadId: string;
}) {
  const queryClient = useQueryClient();
  const [errorCode, setErrorCode] = useState<string>();
  const mounted = useRef(true);
  const streamController = useRef<AbortController | null>(null);
  const threadStateKey = ['thread-state', connectionId, threadId] as const;
  const workspace = useQuery({
    queryKey: ['workspace'],
    queryFn: async () => {
      const response = await fetch('/api/workspace');
      if (!response.ok) throw new Error('WORKSPACE_FAILED');
      return (
        (await response.json()) as {
          data: { graphBreakpoints?: Record<string, Record<string, BreakpointKind>> };
        }
      ).data;
    },
  });
  const interruptLists = toInterruptLists(workspace.data?.graphBreakpoints?.[assistantId] ?? {});

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      streamController.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!registerStreamAborter) return;
    return registerStreamAborter(() => {
      streamController.current?.abort();
    });
  }, [registerStreamAborter]);

  const resume = useMutation({
    mutationFn: async (values: readonly InterruptResumeValue[]) => {
      const controller = new AbortController();
      streamController.current = controller;
      const response = await fetch(
        `/api/connections/${connectionId}/threads/${threadId}/interrupts/resume/stream`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            assistantId,
            checkpointId: snapshot.checkpointId,
            idempotencyKey: crypto.randomUUID(),
            values,
            ...(interruptLists.interruptBefore.length > 0
              ? { interruptBefore: interruptLists.interruptBefore }
              : {}),
            ...(interruptLists.interruptAfter.length > 0
              ? { interruptAfter: interruptLists.interruptAfter }
              : {}),
          }),
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => undefined);
        throw new Error(errorCodeFrom(body));
      }
      await consumeInterruptStream(response, threadId, debuggerCursor, (event) => {
        if (mounted.current) onEvent(event);
      });
    },
    onMutate: () => {
      setErrorCode(undefined);
    },
    onError: (error) => {
      if (!mounted.current) return;
      if (error instanceof Error && error.name === 'AbortError') return;
      setErrorCode(error instanceof Error ? error.message : 'UPSTREAM_UNREACHABLE');
      void queryClient.invalidateQueries({ queryKey: threadStateKey });
    },
    onSuccess: () => {
      if (!mounted.current) return;
      void queryClient.invalidateQueries({ queryKey: threadStateKey });
      void queryClient.invalidateQueries({ queryKey: ['threads', connectionId] });
    },
    onSettled: () => {
      streamController.current = null;
    },
  });

  return (
    <InterruptPanel
      errorCode={errorCode}
      isResuming={resume.isPending}
      key={snapshot.checkpointId}
      onResume={(values) => {
        resume.mutate(values);
      }}
      snapshot={snapshot}
    />
  );
}
