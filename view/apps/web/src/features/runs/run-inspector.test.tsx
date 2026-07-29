// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it } from 'vitest';

import { PayloadViewer } from './payload-viewer.js';
import { RunInspector } from './run-inspector.js';
import { RunTimeline } from './run-timeline.js';

afterEach(cleanup);

function renderLocalized(node: React.ReactNode) {
  return render(<I18nextProvider i18n={createI18n()}>{node}</I18nextProvider>);
}

describe('run inspection', () => {
  it('selects timeline events using accessible buttons', async () => {
    const user = userEvent.setup();
    let selected = '';
    renderLocalized(
      <RunTimeline
        events={[
          {
            type: 'run.started',
            eventId: 'event-1',
            sequence: 1,
            runId: 'run-1',
            threadId: 'thread-1',
          },
        ]}
        onSelect={(eventId) => {
          selected = eventId;
        }}
        selectedEventId={undefined}
      />,
    );

    await user.click(screen.getByRole('button', { name: /run\.started/u }));

    expect(selected).toBe('event-1');
  });

  it('shows normalized details and represents missing optional metrics explicitly', () => {
    renderLocalized(
      <RunInspector
        event={{
          type: 'node.completed',
          eventId: 'event-2',
          sequence: 2,
          nodeId: 'agent',
        }}
      />,
    );

    expect(screen.getByText('agent')).toBeInTheDocument();
    expect(screen.getAllByText('Not reported').length).toBeGreaterThanOrEqual(3);
  });

  it('shows the final assistant response from a completed update payload', () => {
    renderLocalized(
      <RunInspector
        event={{
          type: 'run.completed',
          eventId: 'event-3',
          sequence: 3,
          payload: {
            agent: {
              messages: [
                { type: 'human', content: 'What is the weather in sf?' },
                {
                  type: 'ai',
                  content: 'The current weather in San Francisco is 60°F and foggy.',
                },
              ],
            },
          },
        }}
      />,
    );

    expect(screen.getByText('Assistant response')).toBeInTheDocument();
    expect(
      screen.getByText('The current weather in San Francisco is 60°F and foggy.'),
    ).toBeInTheDocument();
  });

  it('renders assistant output as text rather than executable markup', () => {
    renderLocalized(
      <RunInspector
        event={{
          type: 'run.completed',
          eventId: 'event-4',
          sequence: 4,
          payload: {
            agent: {
              messages: [{ type: 'ai', content: '<img src=x onerror=alert(1)>' }],
            },
          },
        }}
      />,
    );

    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  it('truncates large previews while keeping the complete payload copyable', () => {
    const value = { output: 'x'.repeat(30_000) };

    renderLocalized(<PayloadViewer value={value} />);

    expect(screen.getByText('Preview truncated for performance.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy JSON' })).toBeInTheDocument();
  });
});
