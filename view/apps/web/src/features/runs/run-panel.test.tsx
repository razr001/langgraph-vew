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
        events={events}
        onSelect={() => undefined}
        selectedEvent={events[1]}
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

  it('keeps raw events in the secondary Trace view', async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole('tab', { name: 'Trace' }));

    expect(screen.getByRole('tab', { name: 'Trace' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Event payload')).toBeVisible();
    expect(screen.getByText('Timeline')).toBeVisible();
  });
});
