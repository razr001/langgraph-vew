// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it } from 'vitest';

import { AppShell } from './app-shell.js';

afterEach(() => {
  cleanup();
  document.documentElement.className = '';
  document.documentElement.lang = 'en';
  localStorage.clear();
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

    expect(screen.getByRole('heading', { level: 1, name: 'customer-support' })).toBeInTheDocument();
    expect(screen.getByText('Visual runtime debugger')).toBeInTheDocument();
  });

  it('switches the complete shell to Simplified Chinese', async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(screen.getByRole('button', { name: 'Switch language' }));

    expect(await screen.findByText('图谱')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('zh-CN');
  });

  it('toggles and persists the dark color theme', async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(screen.getByRole('button', { name: 'Toggle color theme' }));

    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('langgraph-view.theme')).toBe('dark');
  });
});
