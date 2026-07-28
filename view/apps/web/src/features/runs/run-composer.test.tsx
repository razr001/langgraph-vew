// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import type { CapabilitySet } from '@langgraph-view/langgraph-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RunComposer } from './run-composer.js';

const supported = { supported: true, evidence: [] } as const;
const capabilities = {
  discovery: supported,
  fork: supported,
  interrupt: supported,
  replay: supported,
  resume: supported,
  stateUpdate: supported,
  streaming: supported,
} satisfies CapabilitySet;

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
            capabilities={capabilities}
            connectionId="connection-1"
            debuggerStatus="idle"
            onEvent={() => undefined}
            onThreadChange={() => undefined}
          />
        </QueryClientProvider>
      </I18nextProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Input' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message 1 content' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'City' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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
            capabilities={capabilities}
            connectionId="connection-1"
            debuggerStatus="idle"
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
});
