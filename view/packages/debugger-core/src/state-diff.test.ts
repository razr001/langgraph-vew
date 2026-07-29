import { describe, expect, it } from 'vitest';

import { diffState, diffStateTree } from './state-diff.js';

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

  it('groups changed paths into a deterministic object and array tree', () => {
    expect(
      diffStateTree(
        { messages: [{ content: 'before', stable: true }], obsolete: true },
        { messages: [{ content: 'after', stable: true }, { content: 'added' }] },
      ),
    ).toEqual([
      {
        children: [
          {
            children: [
              {
                after: 'after',
                before: 'before',
                children: [],
                kind: 'changed',
                label: 'content',
                path: 'messages[0].content',
              },
            ],
            kind: 'changed',
            label: '[0]',
            path: 'messages[0]',
          },
          {
            children: [
              {
                after: 'added',
                children: [],
                kind: 'added',
                label: 'content',
                path: 'messages[1].content',
              },
            ],
            kind: 'added',
            label: '[1]',
            path: 'messages[1]',
          },
        ],
        kind: 'changed',
        label: 'messages',
        path: 'messages',
      },
      {
        before: true,
        children: [],
        kind: 'removed',
        label: 'obsolete',
        path: 'obsolete',
      },
    ]);
  });

  it('keeps empty added and removed collections as visible leaves', () => {
    expect(diffStateTree({ removed: [] }, { added: {} })).toEqual([
      {
        after: {},
        children: [],
        kind: 'added',
        label: 'added',
        path: 'added',
      },
      {
        before: [],
        children: [],
        kind: 'removed',
        label: 'removed',
        path: 'removed',
      },
    ]);
  });
});
