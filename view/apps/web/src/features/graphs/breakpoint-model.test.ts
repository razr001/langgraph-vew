import { describe, expect, it } from 'vitest';

import {
  clearBreakpoint,
  hasBreakpoint,
  nextBreakpointKind,
  toggleBreakpoint,
  toInterruptLists,
} from './breakpoint-model.js';

describe('breakpoint model', () => {
  it('returns empty lists when no breakpoints are set', () => {
    expect(toInterruptLists({})).toEqual({ interruptBefore: [], interruptAfter: [] });
  });

  it('splits a before breakpoint into the before list only', () => {
    expect(toInterruptLists({ agent: 'before' })).toEqual({
      interruptBefore: ['agent'],
      interruptAfter: [],
    });
  });

  it('splits an after breakpoint into the after list only', () => {
    expect(toInterruptLists({ tools: 'after' })).toEqual({
      interruptBefore: [],
      interruptAfter: ['tools'],
    });
  });

  it('places a both breakpoint in both lists', () => {
    expect(toInterruptLists({ agent: 'both' })).toEqual({
      interruptBefore: ['agent'],
      interruptAfter: ['agent'],
    });
  });

  it('derives lists for a mixed set of breakpoints', () => {
    const lists = toInterruptLists({ agent: 'both', tools: 'after', summarize: 'before' });
    expect(lists.interruptBefore).toEqual(['agent', 'summarize']);
    expect(lists.interruptAfter).toEqual(['agent', 'tools']);
  });

  it('reports whether a node has a breakpoint', () => {
    const breakpoints = { agent: 'before' } as const;
    expect(hasBreakpoint(breakpoints, 'agent')).toBe(true);
    expect(hasBreakpoint(breakpoints, 'tools')).toBe(false);
  });

  it('toggles a breakpoint kind on a node', () => {
    expect(toggleBreakpoint({}, 'agent', 'both')).toEqual({ agent: 'both' });
    expect(toggleBreakpoint({ agent: 'before' }, 'agent', 'after')).toEqual({ agent: 'after' });
  });

  it('clears a breakpoint without mutating the original map', () => {
    const original = { agent: 'before', tools: 'after' } as const;
    expect(clearBreakpoint(original, 'agent')).toEqual({ tools: 'after' });
    expect(original).toEqual({ agent: 'before', tools: 'after' });
  });

  it('is a no-op when clearing a node without a breakpoint', () => {
    const breakpoints = { agent: 'before' } as const;
    expect(clearBreakpoint(breakpoints, 'tools')).toBe(breakpoints);
  });
});
describe('nextBreakpointKind', () => {
  it('toggles the before aspect on a node without a breakpoint', () => {
    expect(nextBreakpointKind(undefined, 'before')).toBe('before');
  });

  it('toggles the after aspect on a node without a breakpoint', () => {
    expect(nextBreakpointKind(undefined, 'after')).toBe('after');
  });

  it('promotes before to both when the after aspect is added', () => {
    expect(nextBreakpointKind('before', 'after')).toBe('both');
  });

  it('promotes after to both when the before aspect is added', () => {
    expect(nextBreakpointKind('after', 'before')).toBe('both');
  });

  it('removes only the before aspect from a both breakpoint', () => {
    expect(nextBreakpointKind('both', 'before')).toBe('after');
  });

  it('removes only the after aspect from a both breakpoint', () => {
    expect(nextBreakpointKind('both', 'after')).toBe('before');
  });

  it('clears the breakpoint when its only aspect is toggled off', () => {
    expect(nextBreakpointKind('before', 'before')).toBe('clear');
    expect(nextBreakpointKind('after', 'after')).toBe('clear');
  });
});
