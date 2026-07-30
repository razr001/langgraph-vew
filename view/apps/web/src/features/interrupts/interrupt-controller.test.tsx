// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InterruptController } from './interrupt-controller.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const snapshot = {
  checkpointId: 'checkpoint-1',
  state: { outline: ['Introduction'] },
  interrupts: [
    {
      interruptId: 'interrupt-1',
      nodeId: 'review_outline',
      value: { prompt: 'Review outline' },
    },
  ],
};

const resumeUrl = '/api/connections/connection-1/threads/thread-1/interrupts/resume/stream';

function createQueryClient(graphBreakpoints: Record<string, Record<string, unknown>> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  queryClient.setQueryData(['workspace'], { graphBreakpoints });
  return queryClient;
}

function streamResponse() {
  return new Response('id: 1\nevent: metadata\ndata: {"run_id":"run-resumed"}\n\n', {
    headers: { 'content-type': 'text/event-stream' },
  });
}

describe('InterruptController', () => {
  it('streams a generic resume command and refreshes thread state', async () => {
    const user = userEvent.setup();
    const request = vi.fn<typeof fetch>().mockResolvedValue(streamResponse());
    vi.stubGlobal('fetch', request);
    const queryClient = createQueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const onEvent = vi.fn();
    render(
      <I18nextProvider i18n={createI18n()}>
        <QueryClientProvider client={queryClient}>
          <InterruptController
            assistantId="course-workflow"
            connectionId="connection-1"
            debuggerCursor={4}
            onEvent={onEvent}
            snapshot={snapshot}
            threadId="thread-1"
          />
        </QueryClientProvider>
      </I18nextProvider>,
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Resume value 1 (JSON)' }), {
      target: { value: '{"status":"continue"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Resume' }));

    await waitFor(() => {
      expect(request).toHaveBeenCalledTimes(1);
    });
    expect(request.mock.calls[0]?.[0]).toBe(resumeUrl);
    const requestBody = request.mock.calls[0]?.[1]?.body;
    expect(typeof requestBody).toBe('string');
    if (typeof requestBody !== 'string') throw new Error('Expected a JSON request body.');
    expect(JSON.parse(requestBody)).toMatchObject({
      assistantId: 'course-workflow',
      checkpointId: 'checkpoint-1',
      values: [{ interruptId: 'interrupt-1', value: { status: 'continue' } }],
    });
    await waitFor(() => {
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: ['thread-state', 'connection-1', 'thread-1'],
      });
    });
  });

  it('includes active checkpoint breakpoints in the resume request', async () => {
    const user = userEvent.setup();
    const request = vi.fn<typeof fetch>().mockResolvedValue(streamResponse());
    vi.stubGlobal('fetch', request);
    const queryClient = createQueryClient({ 'course-workflow': { review_outline: 'before' } });
    render(
      <I18nextProvider i18n={createI18n()}>
        <QueryClientProvider client={queryClient}>
          <InterruptController
            assistantId="course-workflow"
            connectionId="connection-1"
            debuggerCursor={4}
            onEvent={vi.fn()}
            snapshot={snapshot}
            threadId="thread-1"
          />
        </QueryClientProvider>
      </I18nextProvider>,
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Resume value 1 (JSON)' }), {
      target: { value: '{"status":"continue"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Resume' }));

    await waitFor(() => {
      expect(request).toHaveBeenCalledTimes(1);
    });
    expect(request.mock.calls[0]?.[0]).toBe(resumeUrl);
    const requestBody = request.mock.calls[0]?.[1]?.body;
    expect(typeof requestBody).toBe('string');
    if (typeof requestBody !== 'string') throw new Error('Expected a JSON request body.');
    const body = JSON.parse(requestBody) as Record<string, unknown>;
    expect(body).toMatchObject({
      assistantId: 'course-workflow',
      checkpointId: 'checkpoint-1',
      interruptBefore: ['review_outline'],
    });
    expect(body).not.toHaveProperty('interruptAfter');
  });
});