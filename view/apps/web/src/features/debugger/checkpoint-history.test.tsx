// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';

import { CheckpointHistory } from './checkpoint-history.js';
import { StateDiff } from './state-diff.js';

describe('checkpoint inspection', () => {
  it('shows ancestry, active position, and selectable checkpoints', () => {
    render(
      <I18nextProvider i18n={createI18n()}>
        <CheckpointHistory
          checkpoints={[
            {
              checkpointId: 'cp-2',
              parentCheckpointId: 'cp-1',
              createdAt: '2026-01-02T00:00:00Z',
              values: {},
            },
            {
              checkpointId: 'cp-1',
              createdAt: '2026-01-01T00:00:00Z',
              values: {},
            },
          ]}
          onSelect={() => undefined}
          selectedCheckpointId="cp-2"
        />
      </I18nextProvider>,
    );

    expect(screen.getByRole('button', { name: /cp-2/u })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText(/Parent: cp-1/u)).toBeInTheDocument();
  });

  it('distinguishes added, removed, and changed state paths', () => {
    render(
      <I18nextProvider i18n={createI18n()}>
        <StateDiff
          after={{ answer: 'new', added: true }}
          before={{ answer: 'old', removed: true }}
        />
      </I18nextProvider>,
    );

    expect(screen.getByText('added')).toHaveAttribute('data-kind', 'added');
    expect(screen.getByText('removed')).toHaveAttribute('data-kind', 'removed');
    expect(screen.getByText('answer')).toHaveAttribute('data-kind', 'changed');
  });

  it('wraps long state values instead of truncating their contents', () => {
    const content = `weather-${'forecast-'.repeat(24)}`;

    render(
      <I18nextProvider i18n={createI18n()}>
        <StateDiff after={{ messages: [{ content }] }} before={{ messages: [] }} />
      </I18nextProvider>,
    );

    const changedValue = screen.getByText(JSON.stringify({ content }));
    expect(changedValue).toHaveClass('whitespace-pre-wrap', 'break-all');
    expect(changedValue).not.toHaveClass('truncate');
  });
});
