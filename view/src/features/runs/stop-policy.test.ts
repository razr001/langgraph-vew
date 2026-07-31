import { describe, expect, it } from 'vitest';

import { decideStop } from './stop-policy';

describe('decideStop', () => {
  it.each([
    ['running', { cancelUpstream: true, emitCancelled: true }],
    ['reconnecting', { cancelUpstream: true, emitCancelled: true }],
    ['interrupted', { cancelUpstream: false, emitCancelled: true }],
    ['cancelling', { cancelUpstream: false, emitCancelled: true }],
    ['idle', { cancelUpstream: false, emitCancelled: false }],
    ['completed', { cancelUpstream: false, emitCancelled: false }],
    ['cancelled', { cancelUpstream: false, emitCancelled: false }],
    ['failed', { cancelUpstream: false, emitCancelled: false }],
  ] as const)(
    'stops a %s run without an upstream cancel once the stream closed',
    (status, expected) => {
      expect(decideStop(status)).toEqual(expected);
    },
  );
});
