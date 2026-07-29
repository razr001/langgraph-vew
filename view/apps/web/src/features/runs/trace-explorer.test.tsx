// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { createI18n } from '@langgraph-view/i18n';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TraceExplorer } from './trace-explorer.js';

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

const events: readonly DebuggerEvent[] = [
  {
    type: 'run.started',
    eventId: 'event-1',
    sequence: 1,
    runId: 'run-root',
    threadId: 'thread-1',
  },
  {
    type: 'node.started',
    eventId: 'event-2',
    sequence: 2,
    nodeId: 'weather_agent',
    payload: {
      event: 'on_chain_start',
      name: 'weather_agent',
      run_id: 'run-root',
      parent_ids: [],
      data: { input: { messages: [{ type: 'human', content: 'weather in sf' }] } },
    },
  },
  {
    type: 'node.started',
    eventId: 'event-3',
    sequence: 3,
    nodeId: 'agent',
    payload: {
      event: 'on_chain_start',
      name: 'agent',
      run_id: 'run-agent',
      parent_ids: ['run-root'],
      data: { input: { messages: [{ type: 'human', content: 'weather in sf' }] } },
    },
  },
  {
    type: 'node.started',
    eventId: 'event-4',
    sequence: 4,
    nodeId: 'ChatOpenAI',
    payload: {
      event: 'on_chat_model_start',
      name: 'ChatOpenAI',
      run_id: 'run-model',
      parent_ids: ['run-root', 'run-agent'],
      data: { input: { messages: [[{ type: 'human', content: 'weather in sf' }]] } },
    },
  },
  {
    type: 'node.completed',
    eventId: 'event-5',
    sequence: 5,
    nodeId: 'ChatOpenAI',
    payload: {
      event: 'on_chat_model_end',
      name: 'ChatOpenAI',
      run_id: 'run-model',
      parent_ids: ['run-root', 'run-agent'],
      data: { output: { generations: [{ message: { type: 'ai', content: '' } }] } },
    },
  },
  {
    type: 'node.started',
    eventId: 'event-6',
    sequence: 6,
    nodeId: 'search',
    payload: {
      event: 'on_tool_start',
      name: 'search',
      run_id: 'run-search',
      parent_ids: ['run-root'],
      data: { input: { query: 'current weather San Francisco' } },
    },
  },
  {
    type: 'node.completed',
    eventId: 'event-7',
    sequence: 7,
    nodeId: 'search',
    payload: {
      event: 'on_tool_end',
      name: 'search',
      run_id: 'run-search',
      parent_ids: ['run-root'],
      data: { output: "It's 60 degrees and foggy." },
    },
  },
  {
    type: 'node.completed',
    eventId: 'event-8',
    sequence: 8,
    nodeId: 'weather_agent',
    payload: {
      event: 'on_chain_end',
      name: 'weather_agent',
      run_id: 'run-root',
      parent_ids: [],
      data: {
        output: {
          messages: [{ type: 'ai', content: 'San Francisco is 60°F and foggy.' }],
        },
      },
    },
  },
];

function renderExplorer() {
  return render(
    <I18nextProvider i18n={createI18n()}>
      <TraceExplorer
        assistantName="weather_agent"
        events={events}
        onSelect={() => undefined}
        selectedEventId={undefined}
      />
    </I18nextProvider>,
  );
}

describe('TraceExplorer', () => {
  it('renders the official-style turn and nested span tree', () => {
    renderExplorer();

    expect(screen.getByRole('heading', { name: 'Turns' })).toBeVisible();
    expect(screen.getByRole('button', { name: /Turn 1 weather_agent/u })).toBeVisible();
    expect(screen.getByRole('button', { name: /^agentrunning$/u })).toBeVisible();
    expect(screen.getByRole('button', { name: /^ChatOpenAIcompleted$/u })).toBeVisible();
    expect(screen.getByRole('button', { name: /^searchcompleted$/u })).toBeVisible();
  });

  it('shows structured input, output, and attributes for the selected span', async () => {
    const user = userEvent.setup();
    renderExplorer();

    await user.click(screen.getByRole('button', { name: /^searchcompleted$/u }));

    expect(screen.getByRole('heading', { name: 'search' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Input' })).toBeVisible();
    expect(screen.getByText(/current weather San Francisco/u)).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Output' })).toBeVisible();
    expect(screen.getByText("It's 60 degrees and foggy.")).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Attributes' })).toBeVisible();
    expect(screen.getByText(/ID run-search/u)).toBeVisible();
    expect(screen.getByText(/on_tool_end/u)).toBeVisible();
  });

  it('navigates to input, output, and attributes from the detail shortcuts', async () => {
    const user = userEvent.setup();
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });
    renderExplorer();

    const input = screen.getByRole('button', { name: 'Input' });
    const output = screen.getByRole('button', { name: 'Output' });
    const attributes = screen.getByRole('button', { name: 'Attributes' });

    await user.click(input);
    expect(input).toHaveAttribute('aria-current', 'true');
    await user.click(output);
    expect(output).toHaveAttribute('aria-current', 'true');
    await user.click(attributes);
    expect(attributes).toHaveAttribute('aria-current', 'true');
    expect(scrollIntoView).toHaveBeenCalledTimes(3);
  });
});
