// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AppShell } from './app-shell.js';

afterEach(() => {
  cleanup();
  document.documentElement.className = '';
  document.documentElement.lang = 'en';
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

function renderShell() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <I18nextProvider i18n={createI18n()}>
      <QueryClientProvider client={queryClient}>
        <AppShell />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe('AppShell', () => {
  it('renders the debugger workspace with a single page heading', () => {
    renderShell();

    expect(screen.getByRole('heading', { level: 1, name: 'LangGraph View' })).toBeInTheDocument();
    expect(screen.queryByText('Visual runtime debugger')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Workspace' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'LangGraph server address' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add connection' })).not.toBeInTheDocument();
    expect(screen.queryByText('Connected')).not.toBeInTheDocument();
  });

  it('bounds the workspace to the viewport below the application header', () => {
    renderShell();

    const graphRegion = screen.getByRole('region', { name: 'Graphs' });
    const workspace = graphRegion.parentElement?.parentElement;
    const main = workspace?.parentElement;

    expect(main).toHaveClass('lg:h-dvh', 'lg:min-h-0', 'lg:overflow-hidden');
    expect(workspace).toHaveClass('min-h-0', 'lg:overflow-hidden');
    expect(graphRegion.parentElement).toHaveClass('min-h-0', 'lg:overflow-hidden');
    expect(graphRegion).toHaveClass('lg:min-h-0');
  });

  it('clears the active server before a failed address switch', async () => {
    const user = userEvent.setup();
    const request = vi.fn((input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url === '/api/workspace') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { version: 2, graphLayouts: {}, preferences: {} },
            }),
          ),
        );
      }
      if (url === '/api/connections') {
        const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
          url?: string;
        };
        if (body.url?.endsWith(':2124')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
              }),
              { status: 502 },
            ),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: 'connection-1',
                name: '127.0.0.1:2024',
                baseUrl: 'http://127.0.0.1:2024',
                capabilities: {
                  discovery: { supported: true, evidence: [] },
                  streaming: { supported: true, evidence: [] },
                  interrupt: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
                  stateUpdate: { supported: true, evidence: [] },
                  resume: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
                  replay: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
                  fork: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
                },
              },
            }),
            { status: 201 },
          ),
        );
      }
      if (url === '/api/connections/connection-1/graphs') {
        return Promise.resolve(new Response(JSON.stringify({ data: [] })));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: {} })));
    });
    vi.stubGlobal('fetch', request);
    renderShell();
    const address = screen.getByRole('textbox', { name: 'LangGraph server address' });

    await user.click(address);
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Connected')).toBeInTheDocument();

    await user.clear(address);
    await user.type(address, 'http://127.0.0.1:2124');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not be reached.');
    expect(screen.queryByText('Connected')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Connect to a LangGraph server to load its graphs.')).toBeVisible();
    });
  });

  it('switches the complete shell to Simplified Chinese', async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(screen.getByRole('button', { name: 'Switch language' }));

    expect(await screen.findByRole('region', { name: '图谱' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('zh-CN');
  });

  it('toggles and persists the dark color theme', async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(screen.getByRole('button', { name: 'Toggle color theme' }));

    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('langgraph-view.theme')).toBe('dark');
  });

  it('places the locale and theme controls at the top-right of the header', () => {
    renderShell();

    const localeButton = screen.getByRole('button', { name: 'Switch language' });
    const themeButton = screen.getByRole('button', { name: 'Toggle color theme' });
    const controls = localeButton.parentElement;

    expect(controls).toHaveClass('ml-auto', 'flex');
    expect(controls).toContainElement(themeButton);
    expect(controls?.parentElement?.tagName).toBe('HEADER');
  });

  it('restores the active thread for the same server after reconnecting', async () => {
    const user = userEvent.setup();
    sessionStorage.setItem(
      'langgraph-view.active-session',
      JSON.stringify({
        assistantId: 'assistant-1',
        baseUrl: 'http://127.0.0.1:2024',
        threadId: 'thread-1',
      }),
    );
    const request = vi.fn((input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url === '/api/workspace') {
        return Promise.resolve(
          new Response(JSON.stringify({ data: { version: 2, graphLayouts: {}, preferences: {} } })),
        );
      }
      if (url === '/api/connections') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: 'connection-1',
                name: 'local',
                baseUrl: 'http://127.0.0.1:2024',
                capabilities: {
                  discovery: { supported: true, evidence: [] },
                  streaming: { supported: true, evidence: [] },
                  interrupt: { supported: true, evidence: [] },
                  stateUpdate: { supported: true, evidence: [] },
                  resume: { supported: true, evidence: [] },
                  replay: { supported: true, evidence: [] },
                  fork: { supported: true, evidence: [] },
                },
              },
            }),
            { status: 201 },
          ),
        );
      }
      if (url === '/api/connections/connection-1/graphs') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ assistantId: 'assistant-1', name: 'Agent' }],
            }),
          ),
        );
      }
      if (url.endsWith('/state')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                values: {},
                nextNodeIds: [],
                tasks: [],
                checkpoint: {
                  threadId: 'thread-1',
                  checkpointId: 'cp-1',
                  checkpointNs: '',
                },
                parentCheckpoint: null,
                metadata: {},
                createdAt: '2026-07-29T00:00:00Z',
                interrupts: [],
              },
            }),
          ),
        );
      }
      if (url.endsWith('/checkpoints')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [] })));
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: {
              nodes: [],
              edges: [],
              input: {},
              state: {},
            },
          }),
        ),
      );
    });
    vi.stubGlobal('fetch', request);
    renderShell();

    await user.click(screen.getByRole('button', { name: 'Connect to server' }));

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith('/api/connections/connection-1/threads/thread-1/state');
    });
  });
});
