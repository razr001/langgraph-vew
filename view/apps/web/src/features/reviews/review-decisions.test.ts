import type { HitlRequest } from '@langgraph-view/langgraph-client';
import { describe, expect, it } from 'vitest';

import {
  buildReviewResponses,
  createReviewDrafts,
  updateActionDecision,
  updateGenericResponse,
  type PendingReviewSnapshot,
} from './review-decisions.js';

const hitl: HitlRequest = {
  actions: [
    {
      name: 'execute_sql',
      arguments: { query: 'DELETE FROM records' },
      allowedDecisions: ['approve', 'edit', 'reject'],
    },
    {
      name: 'ask_user',
      arguments: { prompt: 'Ticket?' },
      allowedDecisions: ['respond'],
    },
  ],
};

const snapshot: PendingReviewSnapshot = {
  checkpointId: 'cp-1',
  interrupts: [
    {
      interruptId: 'interrupt-a',
      value: {},
      namespace: [],
      nodeId: 'review',
      hitl,
    },
    {
      interruptId: 'interrupt-b',
      value: { prompt: 'Risk score?' },
      namespace: [],
      nodeId: 'review',
    },
  ],
};
const standardInterrupt = snapshot.interrupts[0];
if (!standardInterrupt) throw new Error('Expected a standard review interrupt');

describe('review decision builder', () => {
  it('preserves action and interrupt order in the response contract', () => {
    let drafts = createReviewDrafts(snapshot);
    drafts = updateActionDecision(drafts, 0, 0, { type: 'approve' });
    drafts = updateActionDecision(drafts, 0, 1, {
      type: 'respond',
      message: 'SEC-42',
    });
    drafts = updateGenericResponse(drafts, 1, '"high"');

    expect(buildReviewResponses(snapshot, drafts)).toEqual({
      ok: true,
      value: [
        {
          interruptId: 'interrupt-a',
          response: {
            kind: 'hitl',
            decisions: [{ type: 'approve' }, { type: 'respond', message: 'SEC-42' }],
          },
        },
        {
          interruptId: 'interrupt-b',
          response: { kind: 'generic', value: 'high' },
        },
      ],
    });
  });

  it('parses edited arguments and fixes the edited action name to the requested tool', () => {
    let drafts = createReviewDrafts({
      ...snapshot,
      interrupts: [standardInterrupt],
    });
    drafts = updateActionDecision(drafts, 0, 0, {
      type: 'edit',
      argumentsSource: '{ "query": "SELECT 1" }',
    });
    drafts = updateActionDecision(drafts, 0, 1, {
      type: 'respond',
      message: 'Continue',
    });

    expect(
      buildReviewResponses({ ...snapshot, interrupts: [standardInterrupt] }, drafts),
    ).toMatchObject({
      ok: true,
      value: [
        {
          response: {
            decisions: [
              {
                type: 'edit',
                editedAction: {
                  name: 'execute_sql',
                  arguments: { query: 'SELECT 1' },
                },
              },
              { type: 'respond', message: 'Continue' },
            ],
          },
        },
      ],
    });
  });

  it('rejects incomplete, disallowed, and invalid JSON drafts', () => {
    const initial = createReviewDrafts(snapshot);
    expect(buildReviewResponses(snapshot, initial)).toEqual({
      ok: false,
      error: 'REVIEW_INCOMPLETE',
    });

    const disallowed = updateActionDecision(initial, 0, 0, {
      type: 'respond',
      message: 'not allowed',
    });
    expect(buildReviewResponses(snapshot, disallowed)).toEqual({
      ok: false,
      error: 'REVIEW_DECISION_INVALID',
    });

    const invalidJson = updateGenericResponse(initial, 1, '{');
    expect(buildReviewResponses(snapshot, invalidJson)).toEqual({
      ok: false,
      error: 'REVIEW_INCOMPLETE',
    });
  });
});
