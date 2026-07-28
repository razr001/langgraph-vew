import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import type { DebuggerStatus } from '@langgraph-view/debugger-core';
import type { CapabilitySet } from '@langgraph-view/langgraph-client';
import { Button } from '@langgraph-view/ui';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { createRunEventMapper, parseSseFrames } from './run-stream.js';
import { retryStream } from './stream-recovery.js';
import { DebugToolbar } from '../debugger/debug-toolbar.js';

export function RunComposer({
  assistantId,
  capabilities,
  checkpointId,
  activeNodeId,
  connectionId,
  debuggerStatus,
  onClose,
  onEvent,
  onThreadChange,
}: {
  readonly assistantId: string;
  readonly capabilities: CapabilitySet;
  readonly checkpointId?: string | undefined;
  readonly activeNodeId?: string | undefined;
  readonly connectionId: string;
  readonly debuggerStatus: DebuggerStatus;
  readonly onClose: () => void;
  readonly onEvent: (event: DebuggerEvent) => void;
  readonly onThreadChange: (threadId: string) => void;
}) {
  const { t } = useTranslation();
  const [input, setInput] = useState(
    JSON.stringify({ messages: [{ role: 'user', content: 'Hello' }] }, null, 2),
  );
  const [threadId, setThreadId] = useState<string>();
  const [error, setError] = useState<string>();
  const [isRunning, setIsRunning] = useState(false);
  const activeRun = useRef<{
    readonly mapper: ReturnType<typeof createRunEventMapper>;
    readonly runId: string;
    readonly threadId: string;
  } | null>(null);
  const abortController = useRef<AbortController | null>(null);
  const cancellationRequested = useRef(false);
  const wasCancelled = () => cancellationRequested.current;

  async function startRun() {
    setError(undefined);
    let parsedInput: unknown;
    try {
      parsedInput = JSON.parse(input) as unknown;
    } catch {
      setError(t('run.error.input'));
      return;
    }
    setIsRunning(true);
    cancellationRequested.current = false;
    const controller = new AbortController();
    abortController.current = controller;
    let nextThreadId: string | undefined;
    let runId: string | undefined;
    let lastEventId = '-1';
    let mapper: ReturnType<typeof createRunEventMapper> | undefined;

    async function consume(response: Response) {
      if (!response.body || !mapper) throw new Error('RUN_STREAM_FAILED');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let remainder = '';
      let completed = false;
      let chunk = await reader.read();
      while (!chunk.done) {
        const parsed = parseSseFrames(remainder + decoder.decode(chunk.value, { stream: true }));
        remainder = parsed.remainder;
        for (const frame of parsed.frames) {
          if (frame.id) lastEventId = frame.id;
          const event = mapper.map(frame);
          if (event?.type === 'run.started') {
            runId = event.runId;
            if (nextThreadId) {
              activeRun.current = { mapper, runId, threadId: nextThreadId };
            }
          }
          if (event) onEvent(event);
          if (event?.type === 'run.completed' || event?.type === 'run.failed') completed = true;
        }
        chunk = await reader.read();
      }
      if (!completed) throw new Error('STREAM_DISCONNECTED');
    }

    try {
      const response = await fetch(`/api/connections/${connectionId}/runs/stream`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ assistantId, input: parsedInput, threadId }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error('RUN_STREAM_FAILED');
      nextThreadId = response.headers.get('x-thread-id') ?? undefined;
      if (!nextThreadId) throw new Error('THREAD_ID_MISSING');
      setThreadId(nextThreadId);
      onThreadChange(nextThreadId);
      mapper = createRunEventMapper(nextThreadId);
      await consume(response);
    } catch {
      const run = activeRun.current;
      if (!wasCancelled() && run) {
        const recovered = await retryStream({
          initialCursor: lastEventId,
          maxAttempts: 3,
          connect: async (cursor) => {
            const response = await fetch(
              `/api/connections/${connectionId}/threads/${run.threadId}/runs/${run.runId}/stream?lastEventId=${encodeURIComponent(cursor)}`,
              { signal: controller.signal },
            );
            if (!response.ok) throw new Error('RECONNECT_FAILED');
            await consume(response);
            return lastEventId;
          },
        });
        if (!recovered.ok) setError(t('run.error.recovery'));
      }
      if (!wasCancelled() && !run) {
        setError(t('run.error.stream'));
      }
    } finally {
      setIsRunning(false);
      activeRun.current = null;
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
    try {
      const response = await fetch(`/api/connections/${connectionId}/checkpoint-runs/stream`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, assistantId, checkpointId, threadId }),
      });
      if (!response.ok || !response.body) throw new Error('CHECKPOINT_RUN_FAILED');
      const mapper = createRunEventMapper(threadId);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let remainder = '';
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        const parsed = parseSseFrames(remainder + decoder.decode(chunk.value, { stream: true }));
        remainder = parsed.remainder;
        for (const frame of parsed.frames) {
          const event = mapper.map(frame);
          if (event) onEvent(event);
        }
      }
    } catch {
      setError(t('run.error.stream'));
    } finally {
      setIsRunning(false);
    }
  }

  async function pauseRun() {
    const run = activeRun.current;
    if (!run) return;
    const response = await fetch(
      `/api/connections/${connectionId}/threads/${run.threadId}/runs/${run.runId}/cancel`,
      { method: 'POST' },
    );
    if (!response.ok) {
      setError(t('run.error.cancel'));
      return;
    }
    cancellationRequested.current = true;
    abortController.current?.abort();
    const history = await fetch(
      `/api/connections/${connectionId}/threads/${run.threadId}/checkpoints`,
    );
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
    onEvent(run.mapper.interrupt(interruptedAt, activeNodeId ?? '__interrupt__'));
    setIsRunning(false);
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4">
      <section
        aria-labelledby="run-composer-title"
        aria-modal="true"
        className="w-full max-w-xl rounded-lg border bg-card shadow-2xl"
        role="dialog"
      >
        <header className="border-b px-5 py-4">
          <h2 className="font-semibold" id="run-composer-title">
            {t('run.composer.title')}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {threadId ? t('run.thread.current', { threadId }) : t('run.thread.new')}
          </p>
        </header>
        <div className="space-y-3 p-5">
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
          <label className="grid gap-1.5 text-sm font-medium">
            {t('run.input')}
            <textarea
              className="field-input min-h-52 resize-y font-mono text-xs"
              onChange={(event) => {
                setInput(event.target.value);
              }}
              spellCheck={false}
              value={input}
            />
          </label>
          {error ? (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <footer className="flex justify-end gap-2 border-t px-5 py-4">
          <Button onClick={onClose} type="button" variant="ghost">
            {t('connection.cancel')}
          </Button>
          {isRunning ? (
            <Button
              onClick={() => {
                void cancelRun();
              }}
              type="button"
              variant="destructive"
            >
              {t('run.cancel')}
            </Button>
          ) : null}
          <Button
            disabled={isRunning}
            onClick={() => {
              void startRun();
            }}
            type="button"
          >
            {isRunning ? t('run.running') : t('run.start')}
          </Button>
        </footer>
      </section>
    </div>
  );
}
