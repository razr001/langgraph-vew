// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { createI18n } from '@langgraph-view/i18n';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it } from 'vitest';

import { RunPanel } from './run-panel.js';

afterEach(cleanup);

const events: readonly DebuggerEvent[] = [
  {
    type: 'run.started',
    eventId: 'event-1',
    sequence: 1,
    runId: 'run-1',
    threadId: 'thread-1',
  },
  {
    type: 'node.started',
    eventId: 'event-2',
    sequence: 2,
    nodeId: '__start__',
    payload: {
      event: 'on_chain_start',
      name: 'weather_agent',
      run_id: 'run-1',
      parent_ids: [],
      data: {
        input: {
          messages: [{ type: 'human', content: 'what is the weather in sf' }],
        },
      },
    },
  },
];

function renderPanel() {
  return render(
    <I18nextProvider i18n={createI18n()}>
      <RunPanel
        assistantName="weather_agent"
        events={events}
        onSelect={() => undefined}
        selectedEventId="event-2"
        threadId="thread-1"
      />
    </I18nextProvider>,
  );
}

describe('RunPanel', () => {
  it('uses the official-style interaction trace as the default view', () => {
    renderPanel();

    expect(screen.getByText('Thread thread-1')).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Interact' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('what is the weather in sf')).toBeVisible();
    expect(screen.queryByText('Event payload')).not.toBeInTheDocument();
  });

  it('shows the structured call tree in Trace and keeps state separate', async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole('tab', { name: 'Trace' }));

    expect(screen.getByRole('tab', { name: 'Trace' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Turns' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'weather_agent' })).toBeVisible();
    expect(screen.queryByText('Event payload')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'State' }));
    expect(screen.getByRole('tab', { name: 'State' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('heading', { name: 'Turns' })).not.toBeInTheDocument();
  });
});
