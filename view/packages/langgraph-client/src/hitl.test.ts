import { describe, expect, it } from 'vitest';

import { normalizeHitlRequest } from './hitl.js';

describe('HITL request normalization', () => {
  it('normalizes Python middleware requests and preserves action order', () => {
    expect(
      normalizeHitlRequest({
        action_requests: [
          {
            name: 'execute_sql',
            arguments: { query: 'DELETE FROM records' },
            description: 'Review SQL',
          },
          { name: 'send_email', arguments: { to: 'owner@example.com' } },
        ],
        review_configs: [
          {
            action_name: 'execute_sql',
            allowed_decisions: ['approve', 'edit', 'reject'],
            args_schema: { type: 'object' },
          },
          {
            action_name: 'send_email',
            allowed_decisions: ['approve', 'reject'],
          },
        ],
      }),
    ).toEqual({
      actions: [
        {
          name: 'execute_sql',
          arguments: { query: 'DELETE FROM records' },
          description: 'Review SQL',
          allowedDecisions: ['approve', 'edit', 'reject'],
          argumentsSchema: { type: 'object' },
        },
        {
          name: 'send_email',
          arguments: { to: 'owner@example.com' },
          allowedDecisions: ['approve', 'reject'],
        },
      ],
    });
  });

  it('normalizes JavaScript camelCase middleware requests', () => {
    expect(
      normalizeHitlRequest({
        actionRequests: [{ name: 'ask_user', args: { prompt: 'Favourite colour?' } }],
        reviewConfigs: [
          {
            actionName: 'ask_user',
            allowedDecisions: ['respond'],
          },
        ],
      }),
    ).toEqual({
      actions: [
        {
          name: 'ask_user',
          arguments: { prompt: 'Favourite colour?' },
          allowedDecisions: ['respond'],
        },
      ],
    });
  });

  it.each([
    {
      action_requests: [{ name: 'tool', arguments: {} }],
      review_configs: [{ action_name: 'other', allowed_decisions: ['approve'] }],
    },
    {
      action_requests: [{ name: 'tool', arguments: {} }],
      review_configs: [{ action_name: 'tool', allowed_decisions: ['invented'] }],
    },
    {
      action_requests: Array.from({ length: 51 }, () => ({ name: 'tool', arguments: {} })),
      review_configs: Array.from({ length: 51 }, () => ({
        action_name: 'tool',
        allowed_decisions: ['approve'],
      })),
    },
  ])('returns undefined for malformed or excessive review semantics', (value) => {
    expect(normalizeHitlRequest(value)).toBeUndefined();
  });

  it('does not interpret an arbitrary interrupt payload as a tool approval', () => {
    expect(normalizeHitlRequest({ text_to_revise: 'Draft' })).toBeUndefined();
  });
});
