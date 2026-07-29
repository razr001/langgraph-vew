// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InterruptPanel } from './interrupt-panel.js';

afterEach(cleanup);

const snapshot = {
  checkpointId: 'checkpoint-1',
  state: {
    courseTitle: 'Spring AI',
    stats: { chapters: 10, tags: ['Spring AI', 'RAG'] },
  },
  interrupts: [
    {
      interruptId: 'interrupt-1',
      nodeId: 'review_outline',
      value: { prompt: 'Review the generated outline' },
    },
  ],
};

describe('InterruptPanel', () => {
  it('renders state and submits a generic JSON resume value', async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    render(
      <I18nextProvider i18n={createI18n()}>
        <InterruptPanel
          errorCode={undefined}
          isResuming={false}
          onResume={onResume}
          snapshot={snapshot}
        />
      </I18nextProvider>,
    );

    expect(screen.getByText('Spring AI')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: 'Provide a value to resume execution for review_outline',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('interrupt-1')).toBeInTheDocument();

    const editor = screen.getByRole('textbox', { name: 'Resume value 1 (JSON)' });
    expect(editor).toHaveValue('""');
    fireEvent.change(editor, { target: { value: '{"approved":true}' } });
    await user.click(screen.getByRole('button', { name: 'Resume' }));

    expect(onResume).toHaveBeenCalledWith([
      { interruptId: 'interrupt-1', value: { approved: true } },
    ]);
  });

  it('blocks invalid JSON without submitting', async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    render(
      <I18nextProvider i18n={createI18n()}>
        <InterruptPanel
          errorCode={undefined}
          isResuming={false}
          onResume={onResume}
          snapshot={snapshot}
        />
      </I18nextProvider>,
    );

    const editor = screen.getByRole('textbox', { name: 'Resume value 1 (JSON)' });
    fireEvent.change(editor, { target: { value: '{' } });
    await user.click(screen.getByRole('button', { name: 'Resume' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid JSON resume value.');
    expect(onResume).not.toHaveBeenCalled();
  });
});
