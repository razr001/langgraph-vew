import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { Button } from '@langgraph-view/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { createRunEventMapper, parseSseFrames } from './run-stream.js';

export function RunComposer({
  assistantId,
  connectionId,
  onClose,
  onEvent,
}: {
  readonly assistantId: string;
  readonly connectionId: string;
  readonly onClose: () => void;
  readonly onEvent: (event: DebuggerEvent) => void;
}) {
  const { t } = useTranslation();
  const [input, setInput] = useState(
    JSON.stringify({ messages: [{ role: 'user', content: 'Hello' }] }, null, 2),
  );
  const [threadId, setThreadId] = useState<string>();
  const [error, setError] = useState<string>();
  const [isRunning, setIsRunning] = useState(false);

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
    try {
      const response = await fetch(`/api/connections/${connectionId}/runs/stream`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ assistantId, input: parsedInput, threadId }),
      });
      if (!response.ok || !response.body) throw new Error('RUN_STREAM_FAILED');
      const nextThreadId = response.headers.get('x-thread-id');
      if (!nextThreadId) throw new Error('THREAD_ID_MISSING');
      setThreadId(nextThreadId);
      const mapper = createRunEventMapper(nextThreadId);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let remainder = '';
      let completed = false;
      let chunk = await reader.read();
      while (!chunk.done) {
        const parsed = parseSseFrames(remainder + decoder.decode(chunk.value, { stream: true }));
        remainder = parsed.remainder;
        for (const frame of parsed.frames) {
          const event = mapper.map(frame);
          if (event) onEvent(event);
          if (event?.type === 'run.completed' || event?.type === 'run.failed') completed = true;
        }
        chunk = await reader.read();
      }
      if (!completed) {
        const event = mapper.map({ event: 'end', data: null });
        if (event) onEvent(event);
      }
    } catch {
      setError(t('run.error.stream'));
    } finally {
      setIsRunning(false);
    }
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
