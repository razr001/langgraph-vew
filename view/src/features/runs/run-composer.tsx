'use client';

import type { DebuggerEvent, DebuggerStatus } from '@/lib/debugger';
import type { GraphSchema } from '@/lib/langgraph-client';
import { Button } from '@/components/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { toInterruptLists, type BreakpointKind } from '../graphs/breakpoint-model';
import { createRunEventMapper, parseSseFrames } from './run-stream';
import { retryStream } from './stream-recovery';
import { RunInputEditor } from './run-input-editor';

export function RunComposer({
  activeRunId,
  assistantId,
  connectionId,
  onEvent,
  onThreadChange,
  runStatus,
  selectedThreadId,
}: {
  readonly activeRunId?: string | undefined;
  readonly assistantId: string;
  readonly connectionId: string;
  readonly onEvent: (event: DebuggerEvent) => void;
  readonly onThreadChange: (threadId: string) => void;
  readonly runStatus?: DebuggerStatus | undefined;
  readonly selectedThreadId?: string | undefined;
}) {
  const { t } = useTranslation();
  const [threadId, setThreadId] = useState<string>();
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const isRunActive =
    runStatus === 'running' ||
    runStatus === 'interrupted' ||
    runStatus === 'cancelling' ||
    runStatus === 'reconnecting';
  const running = submitting || isRunActive;
  const graphSchema = useQuery({
    queryKey: ['graph-schema', connectionId, assistantId],
    queryFn: async () => {
      const response = await fetch(`/api/connections/${connectionId}/graphs/${assistantId}/schema`);
      if (!response.ok) throw new Error('GRAPH_SCHEMA_FAILED');
      return ((await response.json()) as { data: GraphSchema }).data;
    },
  });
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
  const activeRun = useRef<{
    readonly mapper: ReturnType<typeof createRunEventMapper>;
    readonly runId: string;
    readonly threadId: string;
  } | null>(null);
  const abortController = useRef<AbortController | null>(null);
  const cancellationRequested = useRef(false);
  const operationGeneration = useRef(0);
  const mounted = useRef(true);
  const wasCancelled = () => cancellationRequested.current;
  const isMounted = () => mounted.current;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operationGeneration.current += 1;
      cancellationRequested.current = true;
      abortController.current?.abort();
      abortController.current = null;
      activeRun.current = null;
    };
  }, []);

  useEffect(() => {
    setThreadId(selectedThreadId);
  }, [selectedThreadId]);

  function beginStreamOperation() {
    abortController.current?.abort();
    const controller = new AbortController();
    const generation = operationGeneration.current + 1;
    operationGeneration.current = generation;
    abortController.current = controller;
    cancellationRequested.current = false;
    return {
      controller,
      isCurrent: () => isMounted() && operationGeneration.current === generation,
    };
  }

  function stopRun() {
    cancellationRequested.current = true;
    abortController.current?.abort();
    const targetRunId = activeRunId ?? activeRun.current?.runId;
    const targetThreadId = activeRun.current?.threadId ?? threadId;
    if (targetRunId && targetThreadId) {
      void fetch(
        `/api/connections/${connectionId}/threads/${encodeURIComponent(targetThreadId)}/runs/${encodeURIComponent(targetRunId)}/cancel`,
        { method: 'POST' },
      ).catch(() => undefined);
    }
    setSubmitting(false);
    activeRun.current = null;
    abortController.current = null;
  }

  async function startRun(input: Readonly<Record<string, unknown>>) {
    setError(undefined);
    setSubmitting(true);
    const { controller, isCurrent } = beginStreamOperation();
    let nextThreadId: string | undefined;
    let runId: string | undefined;
    let lastEventId = '-1';
    let mapper: ReturnType<typeof createRunEventMapper> | undefined;

    async function consume(response: Response) {
      if (!response.body || !mapper) throw new Error('RUN_STREAM_FAILED');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let remainder = '';
      let started = false;
      let terminal = false;
      let chunk = await reader.read();
      while (!chunk.done) {
        if (!isCurrent()) {
          await reader.cancel();
          return;
        }
        const parsed = parseSseFrames(remainder + decoder.decode(chunk.value, { stream: true }));
        remainder = parsed.remainder;
        for (const frame of parsed.frames) {
          if (frame.id) lastEventId = frame.id;
          const event = mapper.map(frame);
          if (event?.type === 'run.started') {
            started = true;
            runId = event.runId;
            if (nextThreadId && isCurrent()) {
              activeRun.current = { mapper, runId, threadId: nextThreadId };
            }
          }
          if (event && isCurrent()) onEvent(event);
          if (
            event?.type === 'run.completed' ||
            event?.type === 'run.failed' ||
            event?.type === 'run.interrupted'
          ) {
            terminal = true;
          }
        }
        chunk = await reader.read();
      }
      if (!terminal) {
        if (!started) throw new Error('STREAM_DISCONNECTED');
        if (isCurrent()) onEvent(mapper.complete());
      }
    }

    try {
      const response = await fetch(`/api/connections/${connectionId}/runs/stream`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          assistantId,
          input,
          threadId,
          ...(interruptLists.interruptBefore.length > 0
            ? { interruptBefore: interruptLists.interruptBefore }
            : {}),
          ...(interruptLists.interruptAfter.length > 0
            ? { interruptAfter: interruptLists.interruptAfter }
            : {}),
        }),
        signal: controller.signal,
      });
      if (!isCurrent()) return;
      if (!response.ok || !response.body) throw new Error('RUN_STREAM_FAILED');
      nextThreadId = response.headers.get('x-thread-id') ?? undefined;
      if (!nextThreadId) throw new Error('THREAD_ID_MISSING');
      setThreadId(nextThreadId);
      onThreadChange(nextThreadId);
      mapper = createRunEventMapper(nextThreadId);
      await consume(response);
    } catch {
      if (!isCurrent()) return;
      const run = activeRun.current;
      if (!wasCancelled() && run) {
        const recovered = await retryStream({
          initialCursor: lastEventId,
          maxAttempts: 3,
          connect: async (cursor) => {
            if (!isCurrent()) throw new Error('STREAM_CANCELLED');
            const response = await fetch(
              `/api/connections/${connectionId}/threads/${run.threadId}/runs/${run.runId}/stream?lastEventId=${encodeURIComponent(cursor)}`,
              { signal: controller.signal },
            );
            if (!isCurrent()) throw new Error('STREAM_CANCELLED');
            if (!response.ok) throw new Error('RECONNECT_FAILED');
            await consume(response);
            return lastEventId;
          },
        });
        if (isCurrent() && !recovered.ok) setError(t('run.error.recovery'));
      }
      if (isCurrent() && !wasCancelled() && !run) {
        setError(t('run.error.stream'));
      }
    } finally {
      if (isCurrent()) {
        setSubmitting(false);
        activeRun.current = null;
        abortController.current = null;
      }
    }
  }

  if (graphSchema.isPending) {
    return (
      <p className="border-t bg-card p-4 text-xs text-muted-foreground">
        {t('run.input.schemaLoading')}
      </p>
    );
  }
  if (graphSchema.isError) {
    return (
      <div className="flex items-center justify-between gap-3 border-t bg-card p-4" role="alert">
        <p className="text-xs text-red-600">{t('run.input.schemaError')}</p>
        <Button
          onClick={() => {
            void graphSchema.refetch();
          }}
          size="sm"
          variant="outline"
        >
          {t('run.input.schemaRetry')}
        </Button>
      </div>
    );
  }

  return (
    <section
      aria-label={t('run.composer.title')}
      className="flex min-h-0 flex-col overflow-hidden border-t bg-card"
    >
      <RunInputEditor
        inputSchema={graphSchema.data.input}
        onSubmit={(input) => {
          void startRun(input);
        }}
        onStop={stopRun}
        running={running}
        stateSchema={graphSchema.data.state}
      />
      <div className="shrink-0 space-y-3 border-t px-4 py-3">
        <p className="truncate text-xs text-muted-foreground">
          {threadId ? t('run.thread.current', { threadId }) : t('run.thread.new')}
        </p>
        {error ? (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
