// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ReviewController } from './review-controller.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const pending = {
  data: {
    checkpointId: 'cp-1',
    interrupts: [
      {
        interruptId: 'interrupt-1',
        value: {
          action_requests: [{ name: 'execute_sql', arguments: { query: 'SELECT 1' } }],
          review_configs: [
            { action_name: 'execute_sql', allowed_decisions: ['approve', 'reject'] },
          ],
        },
        namespace: [],
        nodeId: 'review',
        hitl: {
          actions: [
            {
              name: 'execute_sql',
              arguments: { query: 'SELECT 1' },
              allowedDecisions: ['approve', 'reject'],
            },
          ],
        },
      },
    ],
  },
};

function renderController(onEvent = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <I18nextProvider i18n={createI18n()}>
      <QueryClientProvider client={client}>
        <ReviewController
          assistantId="agent"
          connectionId="connection-1"
          debuggerCursor={7}
          debuggerStatus="interrupted"
          onEvent={onEvent}
          threadId="thread-1"
        />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return { client, onEvent };
}

describe('ReviewController', () => {
  it('loads the authoritative review and streams the approved continuation', async () => {
    const user = userEvent.setup();
    const request = vi.fn((_input: string | URL | Request, init?: RequestInit) => {
      if (!init?.method) {
        return Promise.resolve(
          new Response(JSON.stringify(pending), {
            headers: { 'content-type': 'application/json' },
          }),
        );
      }
      return Promise.resolve(
        new Response(
          [
            'id: 1',
            'event: metadata',
            'data: {"run_id":"run-review"}',
            '',
            'id: 2',
            'event: updates',
            'data: {"__interrupt__":[{"id":"interrupt-2","value":{"prompt":"Again?"}}]}',
            '',
            '',
          ].join('\n'),
          { headers: { 'content-type': 'text/event-stream' } },
        ),
      );
    });
    vi.stubGlobal('fetch', request);
    const { onEvent } = renderController();

    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    await user.dblClick(screen.getByRole('button', { name: 'Submit review' }));

    await waitFor(() => {
      expect(onEvent).toHaveBeenCalledWith(
        expect.objectContaining({ runId: 'run-review', sequence: 8, type: 'run.started' }),
      );
    });
    expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        interrupts: [expect.objectContaining({ interruptId: 'interrupt-2' })],
        sequence: 9,
        type: 'run.interrupted',
      }),
    );
    const submission = request.mock.calls.find((call) => call[1]?.method === 'POST');
    expect(request.mock.calls.filter((call) => call[1]?.method === 'POST')).toHaveLength(1);
    expect(submission?.[0]).toBe(
      '/api/connections/connection-1/threads/thread-1/review-responses/stream',
    );
    const submissionBody = submission?.[1]?.body;
    expect(typeof submissionBody).toBe('string');
    if (typeof submissionBody !== 'string') throw new Error('Expected a JSON request body.');
    expect(JSON.parse(submissionBody)).toMatchObject({
      assistantId: 'agent',
      checkpointId: 'cp-1',
      responses: [
        {
          interruptId: 'interrupt-1',
          response: { kind: 'hitl', decisions: [{ type: 'approve' }] },
        },
      ],
    });
  });

  it('preserves the review and reports a stale conflict for reconciliation', async () => {
    const user = userEvent.setup();
    let pendingReads = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: string | URL | Request, init?: RequestInit) => {
        if (!init?.method) {
          pendingReads += 1;
          return Promise.resolve(new Response(JSON.stringify(pending)));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({ error: { code: 'REVIEW_STALE', recoverable: true } }),
            { status: 409 },
          ),
        );
      }),
    );
    renderController();

    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    await user.click(screen.getByRole('button', { name: 'Submit review' }));

    expect(
      await screen.findByText('The graph has moved to another checkpoint. Refreshing state.'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(pendingReads).toBeGreaterThan(1);
    });
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
  });

  it('shows a localized retry when pending review reconciliation fails', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        attempts += 1;
        return Promise.resolve(
          attempts === 1
            ? new Response(null, { status: 502 })
            : new Response(JSON.stringify(pending)),
        );
      }),
    );
    renderController();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The review could not be submitted. Try again.',
    );
    await user.click(screen.getByRole('button', { name: 'Retry review' }));

    expect(await screen.findByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(attempts).toBe(2);
  });
});
