// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RunComposer } from './run-composer';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('RunComposer', () => {
  it('renders a persistent schema-aware input panel instead of a modal', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                input: {
                  type: 'object',
                  properties: { messages: { type: 'array' } },
                },
                state: {
                  type: 'object',
                  properties: { city: { type: 'string', title: 'City' } },
                },
              },
            }),
            { headers: { 'content-type': 'application/json' }, status: 200 },
          ),
        ),
      ),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <I18nextProvider i18n={createI18n()}>
        <QueryClientProvider client={queryClient}>
          <RunComposer
            assistantId="assistant-1"
            connectionId="connection-1"
            onEvent={() => undefined}
            onThreadChange={() => undefined}
          />
        </QueryClientProvider>
      </I18nextProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Input' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /messages.*Optional/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /City.*Optional/ })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Message 1 content' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the submit action visible while schema fields own the overflow', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                input: { type: 'object', properties: {} },
                state: {
                  type: 'object',
                  properties: Object.fromEntries(
                    Array.from({ length: 20 }, (_, index) => [
                      `field-${String(index)}`,
                      { type: 'string' },
                    ]),
                  ),
                },
              },
            }),
          ),
        ),
      ),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <I18nextProvider i18n={createI18n()}>
        <QueryClientProvider client={queryClient}>
          <RunComposer
            assistantId="assistant-1"
            connectionId="connection-1"
            onEvent={() => undefined}
            onThreadChange={() => undefined}
          />
        </QueryClientProvider>
      </I18nextProvider>,
    );

    const composer = await screen.findByRole('region', { name: 'Start a streamed run' });
    const editor = screen.getByRole('region', { name: 'Input' });
    const fieldScroller = screen.getByTestId('run-input-scroll-area');
    const submit = screen.getByRole('button', { name: 'Submit' });

    expect(composer).toHaveClass('flex', 'min-h-0', 'flex-col', 'overflow-hidden');
    expect(editor).toHaveClass('flex', 'min-h-0', 'flex-1', 'flex-col');
    expect(fieldScroller).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto');
    expect(submit.closest('footer')).toHaveClass('shrink-0');
  });

  it('reports an input schema error without claiming the graph failed to load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 502 }))),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <I18nextProvider i18n={createI18n()}>
        <QueryClientProvider client={queryClient}>
          <RunComposer
            assistantId="assistant-1"
            connectionId="connection-1"
            onEvent={() => undefined}
            onThreadChange={() => undefined}
          />
        </QueryClientProvider>
      </I18nextProvider>,
    );

    expect(
      await screen.findByText('The graph input schema could not be loaded.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry input schema' })).toBeInTheDocument();
    expect(screen.queryByText('The graph could not be loaded.')).not.toBeInTheDocument();
  });

  it('aborts an active stream and ignores its late response after unmount', async () => {
    const user = userEvent.setup();
    let resolveRun: ((response: Response) => void) | undefined;
    let runSignal: AbortSignal | undefined;
    const onEvent = vi.fn();
    const onThreadChange = vi.fn();
    const request = vi.fn((_input: string | URL | Request, init?: RequestInit) => {
      if (!init?.method) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                input: {
                  type: 'object',
                  properties: { messages: { type: 'array' } },
                },
                state: { type: 'object', properties: {} },
              },
            }),
            { headers: { 'content-type': 'application/json' }, status: 200 },
          ),
        );
      }
      runSignal = init.signal ?? undefined;
      return new Promise<Response>((resolve) => {
        resolveRun = resolve;
      });
    });
    vi.stubGlobal('fetch', request);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const view = render(
      <StrictMode>
        <I18nextProvider i18n={createI18n()}>
          <QueryClientProvider client={queryClient}>
            <RunComposer
              assistantId="assistant-1"
              connectionId="connection-1"
              onEvent={onEvent}
              onThreadChange={onThreadChange}
            />
          </QueryClientProvider>
        </I18nextProvider>
      </StrictMode>,
    );
    await screen.findByRole('heading', { name: 'Input' });
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => {
      expect(runSignal).toBeDefined();
    });

    view.unmount();
    resolveRun?.(
      new Response(['id: 1', 'event: metadata', 'data: {"run_id":"late-run"}', '', ''].join('\n'), {
        headers: {
          'content-type': 'text/event-stream',
          'x-thread-id': 'late-thread',
        },
      }),
    );
    await waitFor(() => {
      expect(runSignal?.aborted).toBe(true);
    });

    expect(onEvent).not.toHaveBeenCalled();
    expect(onThreadChange).not.toHaveBeenCalled();
  });

  it('processes the active stream after the Strict Mode effect probe', async () => {
    const user = userEvent.setup();
    const onEvent = vi.fn();
    const onThreadChange = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: string | URL | Request, init?: RequestInit) =>
        Promise.resolve(
          init?.method
            ? new Response(
                ['id: 1', 'event: metadata', 'data: {"run_id":"active-run"}', '', ''].join('\n'),
                { headers: { 'x-thread-id': 'active-thread' } },
              )
            : new Response(
                JSON.stringify({
                  data: {
                    input: {
                      type: 'object',
                      properties: { messages: { type: 'array' } },
                    },
                    state: { type: 'object', properties: {} },
                  },
                }),
              ),
        ),
      ),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <StrictMode>
        <I18nextProvider i18n={createI18n()}>
          <QueryClientProvider client={queryClient}>
            <RunComposer
              assistantId="assistant-1"
              connectionId="connection-1"
              onEvent={onEvent}
              onThreadChange={onThreadChange}
            />
          </QueryClientProvider>
        </I18nextProvider>
      </StrictMode>,
    );
    await screen.findByRole('heading', { name: 'Input' });
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(onThreadChange).toHaveBeenCalledWith('active-thread');
    });
    expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({ runId: 'active-run', type: 'run.started' }),
    );
    await waitFor(() => {
      expect(onEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'run.completed' }));
    });
  });

  it('forwards configured node breakpoints on the run start request', async () => {
    const user = userEvent.setup();
    const onEvent = vi.fn();
    const onThreadChange = vi.fn();
    let submittedBody: { interruptBefore?: string[]; interruptAfter?: string[] } | undefined;
    const fetchMock = vi.fn((input: string | URL | Request, init?: RequestInit) => {
      const url = input as string;
      if (init?.method === 'POST') {
        submittedBody = init.body
          ? (JSON.parse(init.body as string) as typeof submittedBody)
          : undefined;
        return Promise.resolve(
          new Response(
            [
              'id: 1',
              'event: metadata',
              'data: {"run_id":"break-run"}',
              '',
              'event: end',
              'data: null',
              '',
              '',
            ].join('\n'),
            { headers: { 'content-type': 'text/event-stream', 'x-thread-id': 'break-thread' } },
          ),
        );
      }
      if (url.includes('/api/workspace')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { graphBreakpoints: { 'assistant-1': { agent: 'both', tools: 'after' } } },
            }),
            { headers: { 'content-type': 'application/json' }, status: 200 },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: {
              input: { type: 'object', properties: { messages: { type: 'array' } } },
              state: { type: 'object', properties: {} },
            },
          }),
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <StrictMode>
        <I18nextProvider i18n={createI18n()}>
          <QueryClientProvider client={queryClient}>
            <RunComposer
              assistantId="assistant-1"
              connectionId="connection-1"
              onEvent={onEvent}
              onThreadChange={onThreadChange}
            />
          </QueryClientProvider>
        </I18nextProvider>
      </StrictMode>,
    );
    await screen.findByRole('heading', { name: 'Input' });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => url === '/api/workspace')).toBe(true);
    });
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(onThreadChange).toHaveBeenCalledWith('break-thread');
    });
    expect(submittedBody).toMatchObject({
      interruptBefore: ['agent'],
      interruptAfter: ['agent', 'tools'],
    });
  });

  it('stops an active run and re-enables submission', async () => {
    const user = userEvent.setup();
    let runSignal: AbortSignal | undefined;
    const onEvent = vi.fn();
    const onStop = vi.fn();
    const onThreadChange = vi.fn();
    const request = vi.fn((input: string | URL | Request, init?: RequestInit) => {
      const url = input as string;
      if (!init?.method) {
        if (url.includes('/api/workspace')) {
          return Promise.resolve(new Response(JSON.stringify({ data: {} })));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                input: { type: 'object', properties: { messages: { type: 'array' } } },
                state: { type: 'object', properties: {} },
              },
            }),
          ),
        );
      }
      runSignal = init.signal ?? undefined;
      return new Promise<Response>((_, reject) => {
        init.signal?.addEventListener('abort', () => {
          reject(new Error('aborted'));
        });
      });
    });
    vi.stubGlobal('fetch', request);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <I18nextProvider i18n={createI18n()}>
        <QueryClientProvider client={queryClient}>
          <RunComposer
            assistantId="assistant-1"
            connectionId="connection-1"
            onEvent={onEvent}
            onStop={onStop}
            onThreadChange={onThreadChange}
          />
        </QueryClientProvider>
      </I18nextProvider>,
    );
    await screen.findByRole('heading', { name: 'Input' });
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(runSignal).toBeDefined();
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: 'Stop' }));

    await waitFor(() => {
      expect(runSignal?.aborted).toBe(true);
    });
    expect(onStop).toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Submit' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();
  });
});
