// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ThreadSelector } from './thread-selector.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderSelector(onSelect = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    onSelect,
    ...render(
      <QueryClientProvider client={queryClient}>
        <I18nextProvider i18n={createI18n()}>
          <ThreadSelector
            activeThreadId="thread-current"
            assistantName="Weather agent"
            connectionId="connection-1"
            graphId="weather_agent"
            onSelect={onSelect}
          />
        </I18nextProvider>
      </QueryClientProvider>,
    ),
  };
}

describe('ThreadSelector', () => {
  it('lists historical threads and selects one', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: [
              {
                threadId: 'thread-newest',
                createdAt: '2026-07-29T08:00:00Z',
                updatedAt: '2026-07-29T10:00:00Z',
                metadata: { graph_id: 'weather_agent' },
                status: 'idle',
              },
              {
                threadId: 'thread-older',
                createdAt: '2026-07-28T08:00:00Z',
                updatedAt: '2026-07-28T09:00:00Z',
                metadata: { graph_id: 'weather_agent' },
                status: 'interrupted',
              },
            ],
          }),
      }),
    );
    const { onSelect } = renderSelector();

    await user.click(screen.getByText('Thread thread-current'));
    expect(await screen.findByRole('button', { name: /thread-newest/u })).toBeVisible();
    expect(screen.getAllByText('Weather agent')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: /thread-older/u }));
    expect(onSelect).toHaveBeenCalledWith('thread-older');
  });

  it('can start a new thread from the selector', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ data: [] }) }),
    );
    const { onSelect } = renderSelector();

    await user.click(screen.getByRole('button', { name: 'New thread' }));
    expect(onSelect).toHaveBeenCalledWith(undefined);
  });
});
