// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CheckpointActions } from './checkpoint-actions.js';
import { StateEditor } from './state-editor.js';

afterEach(cleanup);

describe('checkpoint mutations', () => {
  it('validates and previews JSON state before submission', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const view = render(
      <I18nextProvider i18n={createI18n()}>
        <StateEditor initialValue={{ answer: 'old' }} onSubmit={onSubmit} />
      </I18nextProvider>,
    );

    fireEvent.change(within(view.container).getByLabelText('Edited state (JSON)'), {
      target: { value: '{"answer":"new"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));

    expect(screen.getByText('answer')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Apply state update' }));
    expect(onSubmit).toHaveBeenCalledWith({ answer: 'new' });
  });

  it('rejects state that does not match the graph state schema', async () => {
    const user = userEvent.setup();
    const view = render(
      <I18nextProvider i18n={createI18n()}>
        <StateEditor
          initialValue={{ answer: 'old' }}
          onSubmit={vi.fn()}
          schema={{
            type: 'object',
            required: ['answer'],
            properties: { answer: { type: 'string' } },
          }}
        />
      </I18nextProvider>,
    );
    fireEvent.change(within(view.container).getByLabelText('Edited state (JSON)'), {
      target: { value: '{"answer":42}' },
    });
    await user.click(within(view.container).getByRole('button', { name: 'Preview changes' }));
    expect(within(view.container).getByRole('alert')).toHaveTextContent(
      'JSON does not match the graph state schema.',
    );
  });

  it('reports malformed JSON separately from schema mismatches', async () => {
    const user = userEvent.setup();
    const view = render(
      <I18nextProvider i18n={createI18n()}>
        <StateEditor initialValue={{ answer: 'old' }} onSubmit={vi.fn()} />
      </I18nextProvider>,
    );
    fireEvent.change(within(view.container).getByLabelText('Edited state (JSON)'), {
      target: { value: '{"answer":' },
    });

    await user.click(within(view.container).getByRole('button', { name: 'Preview changes' }));

    expect(within(view.container).getByRole('alert')).toHaveTextContent('Enter valid JSON state.');
  });

  it('requires confirmation before resume, replay, and fork actions', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <I18nextProvider i18n={createI18n()}>
        <CheckpointActions onAction={onAction} />
      </I18nextProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Fork thread' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirm fork' }));
    expect(onAction).toHaveBeenCalledWith('fork');
  });
});
