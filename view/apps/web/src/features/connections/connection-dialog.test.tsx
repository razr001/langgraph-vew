// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConnectionDialog } from './connection-dialog.js';

afterEach(cleanup);

function renderDialog(request = vi.fn()) {
  render(
    <I18nextProvider i18n={createI18n()}>
      <ConnectionDialog onClose={() => undefined} request={request} />
    </I18nextProvider>,
  );
  return request;
}

describe('ConnectionDialog', () => {
  it('validates required fields before making a request', async () => {
    const user = userEvent.setup();
    const request = renderDialog();

    await user.clear(screen.getByLabelText('Name'));
    await user.click(screen.getByRole('button', { name: 'Connect' }));

    expect(request).not.toHaveBeenCalled();
  });

  it('submits credentials transiently and shows a verified connection', async () => {
    const user = userEvent.setup();
    const request = renderDialog(
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: { name: 'Local graph' } }),
      }),
    );

    await user.type(screen.getByLabelText('API key (optional)'), 'secret-value');
    await user.click(screen.getByRole('button', { name: 'Connect' }));

    expect(request).toHaveBeenCalledTimes(1);
    const [url, init] = request.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/connections');
    expect(init.method).toBe('POST');
    expect(init.body).toContain('secret-value');
    expect(await screen.findByText('Connection verified')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('secret-value')).not.toBeInTheDocument();
  });
});
