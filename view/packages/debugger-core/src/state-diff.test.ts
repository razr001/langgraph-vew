import { describe, expect, it } from 'vitest';

import { diffState } from './state-diff.js';

describe('diffState', () => {
  it('classifies added, removed, and changed nested paths deterministically', () => {
    const result = diffState(
      {
        messages: [{ content: 'before' }],
        route: 'support',
        obsolete: true,
      },
      {
        messages: [{ content: 'after' }],
        route: 'support',
        confidence: 0.9,
      },
    );

    expect(result).toEqual([
      { kind: 'added', path: 'confidence', after: 0.9 },
      { kind: 'changed', path: 'messages[0].content', before: 'before', after: 'after' },
      { kind: 'removed', path: 'obsolete', before: true },
    ]);
  });

  it('treats arrays and primitive root replacements as stable paths', () => {
    expect(diffState([1, 2], [1, 3, 4])).toEqual([
      { kind: 'changed', path: '[1]', before: 2, after: 3 },
      { kind: 'added', path: '[2]', after: 4 },
    ]);
    expect(diffState('before', 'after')).toEqual([
      { kind: 'changed', path: '$', before: 'before', after: 'after' },
    ]);
  });
});
