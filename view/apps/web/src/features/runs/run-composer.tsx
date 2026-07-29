import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import type { DebuggerStatus } from '@langgraph-view/debugger-core';
import type { CapabilitySet, GraphSchema } from '@langgraph-view/langgraph-client';
import { Button } from '@langgraph-view/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { createRunEventMapper, parseSseFrames } from './run-stream.js';
import { retryStream } from './stream-recovery.js';
import { RunInputEditor } from './run-input-editor.js';
import { DebugToolbar } from '../debugger/debug-toolbar.js';

export function RunComposer({
  assistantId,
  capabilities,
  checkpointId,
  activeNodeId,
  connectionId,
  debuggerCursor = 0,
  debuggerStatus,
  onEvent,
  onThreadChange,
  selectedThreadId,
}: {
  readonly assistantId: string;
  readonly capabilities: CapabilitySet;
  readonly checkpointId?: string | undefined;
  readonly activeNodeId?: string | undefined;
  readonly connectionId: string;
  readonly debuggerCursor?: number | undefined;
  readonly debuggerStatus: DebuggerStatus;
  readonly onEvent: (event: DebuggerEvent) => void;
  readonly onThreadChange: (threadId: string) => void;
  readonly selectedThreadId?: string | undefined;
}) {
  const { t } = useTranslation();
  const [threadId, setThreadId] = useState<string>();
  const [error, setError] = useState<string>();
  const [isRunning, setIsRunning] = useState(false);
  const showDebugControls = ['running', 'interrupted', 'reconnecting', 'cancelling'].includes(
    debuggerStatus,
  );
  const graphSchema = useQuery({
    queryKey: ['graph-schema', connectionId, assistantId],
    queryFn: async () => {
      const response = await fetch(`/api/connections/${connectionId}/graphs/${assistantId}/schema`);
      if (!response.ok) throw new Error('GRAPH_SCHEMA_FAILED');
      return ((await response.json()) as { data: GraphSchema }).data;
    },
  });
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

  async function startRun(input: Readonly<Record<string, unknown>>) {
    setError(undefined);
    setIsRunning(true);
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
        body: JSON.stringify({ assistantId, input, threadId }),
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
        setIsRunning(false);
        activeRun.current = null;
        abortController.current = null;
      }
    }
  }

  async function cancelRun() {
    const run = activeRun.current;
    if (!run) return;
    cancellationRequested.current = true;
    onEvent(run.mapper.control('run.cancel.requested'));
    const response = await fetch(
      `/api/connections/${connectionId}/threads/${run.threadId}/runs/${run.runId}/cancel`,
      { method: 'POST' },
    );
    if (!isMounted()) return;
    if (!response.ok) {
      setError(t('run.error.cancel'));
      cancellationRequested.current = false;
      return;
    }
    abortController.current?.abort();
    onEvent(run.mapper.control('run.cancelled'));
    setIsRunning(false);
  }

  async function runFromCheckpoint(action: 'resume' | 'step') {
    if (!checkpointId || !threadId) {
      setError(t('debug.actionUnavailable'));
      return;
    }
    setError(undefined);
    setIsRunning(true);
    const { controller, isCurrent } = beginStreamOperation();
    try {
      const response = await fetch(`/api/connections/${connectionId}/checkpoint-runs/stream`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, assistantId, checkpointId, threadId }),
        signal: controller.signal,
      });
      if (!isCurrent()) return;
      if (!response.ok || !response.body) throw new Error('CHECKPOINT_RUN_FAILED');
      const mapper = createRunEventMapper(threadId, debuggerCursor);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let remainder = '';
      let started = false;
      let terminal = false;
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        if (!isCurrent()) {
          await reader.cancel();
          return;
        }
        const parsed = parseSseFrames(remainder + decoder.decode(chunk.value, { stream: true }));
        remainder = parsed.remainder;
        for (const frame of parsed.frames) {
          const event = mapper.map(frame);
          if (event?.type === 'run.started') started = true;
          if (
            event?.type === 'run.completed' ||
            event?.type === 'run.failed' ||
            event?.type === 'run.interrupted'
          ) {
            terminal = true;
          }
          if (event && isCurrent()) onEvent(event);
        }
      }
      if (started && !terminal && isCurrent()) onEvent(mapper.complete());
    } catch {
      if (isCurrent()) setError(t('run.error.stream'));
    } finally {
      if (isCurrent()) {
        setIsRunning(false);
        abortController.current = null;
      }
    }
  }

  async function pauseRun() {
    const run = activeRun.current;
    if (!run) return;
    const response = await fetch(
      `/api/connections/${connectionId}/threads/${run.threadId}/runs/${run.runId}/cancel`,
      { method: 'POST' },
    );
    if (!isMounted()) return;
    if (!response.ok) {
      setError(t('run.error.cancel'));
      return;
    }
    cancellationRequested.current = true;
    abortController.current?.abort();
    const history = await fetch(
      `/api/connections/${connectionId}/threads/${run.threadId}/checkpoints`,
    );
    if (!isMounted()) return;
    if (!history.ok) {
      setError(t('checkpoint.error'));
      return;
    }
    const checkpoints = (await history.json()) as {
      data: readonly { readonly checkpointId: string }[];
    };
    const interruptedAt = checkpoints.data[0]?.checkpointId;
    if (!interruptedAt) {
      setError(t('checkpoint.error'));
      return;
    }
    if (!isMounted()) return;
    onEvent(run.mapper.interrupt(interruptedAt, activeNodeId ?? '__interrupt__'));
    setIsRunning(false);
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
        disabled={isRunning}
        inputSchema={graphSchema.data.input}
        onSubmit={(input) => {
          void startRun(input);
        }}
        stateSchema={graphSchema.data.state}
      />
      <div className="shrink-0 space-y-3 border-t px-4 py-3">
        <p className="truncate text-xs text-muted-foreground">
          {threadId ? t('run.thread.current', { threadId }) : t('run.thread.new')}
        </p>
        {showDebugControls ? (
          <DebugToolbar
            capabilities={capabilities}
            onContinue={() => {
              void runFromCheckpoint('resume');
            }}
            onPause={() => {
              void pauseRun();
            }}
            onStep={() => {
              void runFromCheckpoint('step');
            }}
            onStop={() => {
              void cancelRun();
            }}
            status={debuggerStatus}
          />
        ) : null}
        {error ? (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
