// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ReviewPanel } from './review-panel.js';
import type { PendingReviewSnapshot } from './review-decisions.js';

afterEach(cleanup);

const snapshot: PendingReviewSnapshot = {
  checkpointId: 'cp-1',
  interrupts: [
    {
      interruptId: 'interrupt-1',
      value: {},
      namespace: [],
      nodeId: 'review',
      hitl: {
        actions: [
          {
            name: 'execute_sql',
            arguments: { query: 'DELETE FROM records' },
            description: 'Review this SQL statement',
            allowedDecisions: ['approve', 'edit', 'reject'],
          },
        ],
      },
    },
  ],
};

function renderPanel(properties: Partial<React.ComponentProps<typeof ReviewPanel>> = {}) {
  const onSubmit = properties.onSubmit ?? vi.fn();
  render(
    <I18nextProvider i18n={createI18n()}>
      <ReviewPanel isSubmitting={false} onSubmit={onSubmit} snapshot={snapshot} {...properties} />
    </I18nextProvider>,
  );
  return { onSubmit };
}

describe('ReviewPanel', () => {
  it('shows the proposed action and only its permitted decisions', () => {
    renderPanel();

    expect(screen.getByText('execute_sql')).toBeInTheDocument();
    expect(screen.getByText('Review this SQL statement')).toBeInTheDocument();
    expect(screen.getByText(/DELETE FROM records/u)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Respond' })).not.toBeInTheDocument();
  });

  it('collects an edited action before submitting', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderPanel();

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const editor = screen.getByLabelText('Edited arguments (JSON)');
    fireEvent.change(editor, { target: { value: '{ "query": "SELECT 1" }' } });
    await user.click(screen.getByRole('button', { name: 'Submit review' }));

    expect(onSubmit).toHaveBeenCalledWith([
      {
        interruptId: 'interrupt-1',
        response: {
          kind: 'hitl',
          decisions: [
            {
              type: 'edit',
              editedAction: {
                name: 'execute_sql',
                arguments: { query: 'SELECT 1' },
              },
            },
          ],
        },
      },
    ]);
  });

  it('validates a generic JSON response and disables duplicate submission', async () => {
    const user = userEvent.setup();
    const generic: PendingReviewSnapshot = {
      ...snapshot,
      interrupts: [
        {
          interruptId: 'interrupt-generic',
          value: { prompt: 'Provide a risk score' },
          namespace: [],
          nodeId: 'review',
        },
      ],
    };
    const { onSubmit } = renderPanel({ snapshot: generic });

    await user.click(screen.getByRole('button', { name: 'Submit review' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Complete every review response.');

    fireEvent.change(screen.getByLabelText('Response value (JSON)'), {
      target: { value: '7' },
    });
    await user.click(screen.getByRole('button', { name: 'Submit review' }));
    expect(onSubmit).toHaveBeenCalledWith([
      {
        interruptId: 'interrupt-generic',
        response: { kind: 'generic', value: 7 },
      },
    ]);

    renderPanel({ isSubmitting: true });
    expect(screen.getAllByRole('button', { name: 'Submitting…' })[0]).toBeDisabled();
  });
});
