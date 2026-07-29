import { readFileSync } from 'node:fs';

import {
  normalizeHitlRequest,
  parseThreadState,
  type ThreadState,
} from '../../packages/langgraph-client/src/index.js';
import { describe, expect, it } from 'vitest';

interface HitlFixtures {
  readonly python: unknown;
  readonly javascript: unknown;
  readonly generic: unknown;
  readonly parallel: unknown;
  readonly chained: readonly {
    readonly checkpointId: string;
    readonly interruptId: string;
  }[];
}

const fixtures = JSON.parse(
  readFileSync(new URL('../fixtures/hitl-contracts.json', import.meta.url), 'utf8'),
) as HitlFixtures;

function parseState(value: unknown): ThreadState {
  const parsed = parseThreadState(value);
  if (!parsed.ok) throw new Error(parsed.error.code);
  return parsed.value;
}

describe('Human-in-the-loop compatibility fixtures', () => {
  it('normalizes Python and JavaScript standard review requests', () => {
    const python = parseState(fixtures.python);
    const javascript = parseState(fixtures.javascript);

    expect(normalizeHitlRequest(python.tasks[0]?.interrupts[0]?.value)).toMatchObject({
      actions: [{ name: 'execute_sql', allowedDecisions: ['approve', 'edit', 'reject'] }],
    });
    expect(normalizeHitlRequest(javascript.interrupts[0]?.value)).toMatchObject({
      actions: [{ name: 'ask_user', allowedDecisions: ['respond'] }],
    });
  });

  it('keeps generic, parallel, and chained interrupt identities distinct', () => {
    const generic = parseState(fixtures.generic);
    const parallel = parseState(fixtures.parallel);
    const parallelIds = parallel.tasks.flatMap((task) =>
      task.interrupts.map((interrupt) => interrupt.interruptId),
    );

    expect(normalizeHitlRequest(generic.interrupts[0]?.value)).toBeUndefined();
    expect(parallelIds).toEqual(['interrupt-a', 'interrupt-b']);
    expect(new Set(fixtures.chained.map((item) => item.checkpointId)).size).toBe(2);
    expect(new Set(fixtures.chained.map((item) => item.interruptId)).size).toBe(2);
  });
});
