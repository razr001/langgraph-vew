import { describe, expect, it } from 'vitest';
import {
  createDebuggerState,
  reduceDebuggerState,
  type DebuggerEvent,
} from '@langgraph-view/debugger-core';

import { createRunEventMapper } from './run-stream.js';
import { retryStream } from './stream-recovery.js';

describe('retryStream', () => {
  it('reconnects with bounded backoff and preserves the last event cursor', async () => {
    const attempts: string[] = [];
    const delays: number[] = [];

    const result = await retryStream({
      initialCursor: 'event-3',
      maxAttempts: 3,
      connect: (cursor) => {
        attempts.push(cursor);
        return attempts.length < 3
          ? Promise.reject(new Error('disconnect'))
          : Promise.resolve('event-5');
      },
      wait: (milliseconds) => {
        delays.push(milliseconds);
        return Promise.resolve();
      },
    });

    expect(result).toEqual({ ok: true, cursor: 'event-5', attempts: 3 });
    expect(attempts).toEqual(['event-3', 'event-3', 'event-3']);
    expect(delays).toEqual([250, 500]);
  });

  it('returns a manual recovery result after exhausting retries', async () => {
    const result = await retryStream({
      initialCursor: 'event-8',
      maxAttempts: 2,
      connect: () => Promise.reject(new Error('offline')),
      wait: () => Promise.resolve(),
    });

    expect(result).toEqual({ ok: false, cursor: 'event-8', attempts: 2 });
  });

  it('deduplicates replayed frames during a cancellation race', () => {
    const mapper = createRunEventMapper('thread-1');
    const metadata = { id: '1', event: 'metadata', data: { run_id: 'run-1' } };
    const events = [
      mapper.map(metadata),
      mapper.control('run.cancel.requested'),
      mapper.map(metadata),
      mapper.control('run.cancelled'),
    ].filter((event): event is DebuggerEvent => event !== undefined);

    const state = events.reduce(reduceDebuggerState, createDebuggerState());

    expect(state).toMatchObject({ status: 'cancelled', cursor: 3 });
    expect(state.diagnostics).toEqual([]);
  });
});
