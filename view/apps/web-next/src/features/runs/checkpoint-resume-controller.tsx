'use client';

import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { toInterruptLists, type BreakpointKind } from '../graphs/breakpoint-model';
import { CheckpointResumePanel } from './checkpoint-resume-panel';
import { createRunEventMapper, parseSseFrames } from './run-stream';

const errorCodes = new Set(['RUN_INPUT_INVALID', 'UPSTREAM_UNREACHABLE']);

function errorCodeFrom(responseBody: unknown): string {
  if (typeof responseBody !== 'object' || responseBody === null) return 'UPSTREAM_UNREACHABLE';
  const error = (responseBody as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return 'UPSTREAM_UNREACHABLE';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && errorCodes.has(code) ? code : 'UPSTREAM_UNREACHABLE';
}

async function consumeResumeStream(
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

interface CheckpointResumeRequest {
  readonly interruptBefore: readonly string[];
  readonly interruptAfter: readonly string[];
}

interface WorkspaceBreakpoints {
  readonly graphBreakpoints?: Readonly<Record<string, Readonly<Record<string, BreakpointKind>>>>;
}

export function CheckpointResumeController({
  assistantId,
  connectionId,
  checkpointId,
  debuggerCursor,
  nextNodeIds,
  onEvent,
  onResumeStateChange,
  threadId,
}: {
  readonly assistantId: string;
  readonly connectionId: string;
  readonly checkpointId: string | undefined;
  readonly debuggerCursor: number;
  readonly nextNodeIds: readonly string[];
  readonly onEvent: (event: DebuggerEvent) => void;
  readonly onResumeStateChange?: (active: boolean) => void;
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
      return ((await response.json()) as { data: WorkspaceBreakpoints }).data;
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

  const resume = useMutation({
    mutationFn: async (request: CheckpointResumeRequest) => {
      const controller = new AbortController();
      streamController.current = controller;
      const response = await fetch(`/api/connections/${connectionId}/checkpoint-runs/stream`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          assistantId,
          threadId,
          checkpointId,
          ...(request.interruptBefore.length > 0
            ? { interruptBefore: request.interruptBefore }
            : {}),
          ...(request.interruptAfter.length > 0 ? { interruptAfter: request.interruptAfter } : {}),
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => undefined);
        throw new Error(errorCodeFrom(body));
      }
      await consumeResumeStream(response, threadId, debuggerCursor, (event) => {
        if (mounted.current) onEvent(event);
      });
    },
    onMutate: () => {
      setErrorCode(undefined);
      onResumeStateChange?.(true);
    },
    onError: (error) => {
      if (!mounted.current) return;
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
      onResumeStateChange?.(false);
    },
  });

  function continueRequest(): CheckpointResumeRequest {
    const interruptBefore = interruptLists.interruptBefore.filter(
      (nodeId) => !nextNodeIds.includes(nodeId),
    );
    return {
      interruptBefore,
      interruptAfter: interruptLists.interruptAfter,
    };
  }

  return (
    <CheckpointResumePanel
      errorCode={errorCode}
      isResuming={resume.isPending}
      onContinue={() => {
        resume.mutate(continueRequest());
      }}
      onStep={() => {
        resume.mutate({ interruptBefore: [], interruptAfter: [...nextNodeIds] });
      }}
      pausedNodeIds={nextNodeIds}
    />
  );
}
