import { describe, expect, it } from 'vitest';

import { matchesJsonSchema } from './json-schema.js';

describe('matchesJsonSchema', () => {
  it('resolves local references and const values in message unions', () => {
    const schema = {
      $defs: {
        AIMessage: {
          type: 'object',
          required: ['content'],
          properties: {
            content: { type: 'string' },
            type: { const: 'ai', type: 'string' },
          },
        },
        HumanMessage: {
          type: 'object',
          required: ['content'],
          properties: {
            content: { type: 'string' },
            type: { const: 'human', type: 'string' },
          },
        },
      },
      type: 'object',
      properties: {
        messages: {
          type: 'array',
          items: {
            oneOf: [{ $ref: '#/$defs/AIMessage' }, { $ref: '#/$defs/HumanMessage' }],
          },
        },
      },
    };

    expect(
      matchesJsonSchema({ messages: [{ content: 'What is the weather?', type: 'human' }] }, schema),
    ).toBe(true);
    expect(matchesJsonSchema({ messages: [{ content: 'Unknown', type: 'other' }] }, schema)).toBe(
      false,
    );
  });
});
