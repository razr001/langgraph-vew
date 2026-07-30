// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CheckpointResumeController } from './checkpoint-resume-controller.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const stream = () =>
  new Response(
    'id: 1\nevent: metadata\ndata: {"run_id":"run-resumed"}\n\nid: 2\nevent: end\ndata: null\n\n',
    { headers: { 'content-type': 'text/event-stream' } },
  );

function renderController(nextNodeIds: readonly string[], onEvent: (event: DebuggerEvent) => void) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  queryClient.setQueryData(['workspace'], {
    graphBreakpoints: { agent: { agent: 'after', tools: 'before' } },
  });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <I18nextProvider i18n={createI18n()}>
      <QueryClientProvider client={queryClient}>
        <CheckpointResumeController
          assistantId="agent"
          connectionId="connection-1"
          checkpointId="checkpoint-1"
          debuggerCursor={4}
          nextNodeIds={nextNodeIds}
          onEvent={onEvent}
          threadId="thread-1"
        />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return invalidate;
}

describe('CheckpointResumeController', () => {
  it('steps one node by interrupting after the next node', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(stream());
    vi.stubGlobal('fetch', request);
    const onEvent = vi.fn();
    const invalidate = renderController(['agent'], onEvent);

    fireEvent.click(screen.getByRole('button', { name: 'Step' }));

    await waitFor(() => {
      expect(request).toHaveBeenCalledTimes(1);
    });
    expect(request.mock.calls[0]?.[0]).toBe('/api/connections/connection-1/checkpoint-runs/stream');
    const requestBody = request.mock.calls[0]?.[1]?.body;
    expect(typeof requestBody).toBe('string');
    if (typeof requestBody !== 'string') throw new Error('Expected a JSON request body.');
    const body = JSON.parse(requestBody) as Record<string, unknown>;
    expect(body).toMatchObject({
      assistantId: 'agent',
      threadId: 'thread-1',
      checkpointId: 'checkpoint-1',
      interruptAfter: ['agent'],
    });
    expect(body).not.toHaveProperty('interruptBefore');
    await waitFor(() => {
      expect(onEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'run.completed' }));
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['thread-state', 'connection-1', 'thread-1'],
    });
  });

  it('continues with breakpoints minus the next node before-breakpoint', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(stream());
    vi.stubGlobal('fetch', request);
    renderController(['tools'], vi.fn());

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => {
      expect(request).toHaveBeenCalledTimes(1);
    });
    const requestBody = request.mock.calls[0]?.[1]?.body;
    expect(typeof requestBody).toBe('string');
    if (typeof requestBody !== 'string') throw new Error('Expected a JSON request body.');
    const body = JSON.parse(requestBody) as Record<string, unknown>;
    expect(body).toMatchObject({
      assistantId: 'agent',
      threadId: 'thread-1',
      checkpointId: 'checkpoint-1',
      interruptAfter: ['agent'],
    });
    expect(body).not.toHaveProperty('interruptBefore');
  });

  it('surfaces an error code when the resume stream is unreachable', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true } }), {
        status: 502,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', request);
    renderController(['agent'], vi.fn());

    fireEvent.click(screen.getByRole('button', { name: 'Step' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });
});
