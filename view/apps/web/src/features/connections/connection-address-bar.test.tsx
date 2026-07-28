// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConnectionAddressBar } from './connection-address-bar.js';

const capabilities = {
  discovery: { supported: true, evidence: [] },
  streaming: { supported: true, evidence: [] },
  interrupt: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
  stateUpdate: { supported: true, evidence: [] },
  resume: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
  replay: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
  fork: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
} as const;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function renderAddressBar({
  onConnected = vi.fn(),
  onConnecting = vi.fn(),
  request = vi.fn(),
} = {}) {
  render(
    <I18nextProvider i18n={createI18n()}>
      <ConnectionAddressBar
        onConnected={onConnected}
        onConnecting={onConnecting}
        request={request}
      />
    </I18nextProvider>,
  );
  return { onConnected, onConnecting, request };
}

describe('ConnectionAddressBar', () => {
  it('connects on Enter, announces success, and remembers only the canonical address', async () => {
    const user = userEvent.setup();
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            id: 'connection-1',
            name: '127.0.0.1:2124',
            baseUrl: 'http://127.0.0.1:2124',
            capabilities,
          },
        }),
        { status: 201 },
      ),
    );
    const handlers = renderAddressBar({ request });
    const address = screen.getByRole('textbox', { name: 'LangGraph server address' });

    await user.clear(address);
    await user.type(address, '127.0.0.1:2124/');
    await user.keyboard('{Enter}');

    expect(handlers.onConnecting).toHaveBeenCalledOnce();
    expect(handlers.onConnected).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'connection-1',
        baseUrl: 'http://127.0.0.1:2124',
      }),
    );
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(address).toHaveValue('http://127.0.0.1:2124');
    expect(localStorage.getItem('langgraph-view.server-address')).toBe('http://127.0.0.1:2124');
    expect(localStorage.getItem('langgraph-view.connection-id')).toBeNull();
  });

  it('shows a recoverable error without claiming the server is connected', async () => {
    const user = userEvent.setup();
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
        }),
        { status: 502 },
      ),
    );
    renderAddressBar({ request });

    await user.click(screen.getByRole('button', { name: 'Connect to server' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not be reached.');
    expect(screen.queryByText('Connected')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect to server' })).toBeEnabled();
  });

  it('announces limited capabilities after connecting', async () => {
    const user = userEvent.setup();
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            id: 'connection-1',
            name: '127.0.0.1:2024',
            baseUrl: 'http://127.0.0.1:2024',
            capabilities,
          },
        }),
        { status: 201 },
      ),
    );
    renderAddressBar({ request });

    await user.click(screen.getByRole('button', { name: 'Connect to server' }));

    expect(await screen.findByText('Limited capabilities')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Connected, limited capabilities');
  });
});
