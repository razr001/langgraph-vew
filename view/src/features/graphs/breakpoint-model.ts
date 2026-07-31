export type BreakpointKind = 'before' | 'after' | 'both';

export type BreakpointMap = Readonly<Record<string, BreakpointKind>>;

export interface InterruptLists {
  readonly interruptBefore: readonly string[];
  readonly interruptAfter: readonly string[];
}

export function toInterruptLists(breakpoints: BreakpointMap): InterruptLists {
  const interruptBefore: string[] = [];
  const interruptAfter: string[] = [];
  for (const [nodeId, kind] of Object.entries(breakpoints)) {
    if (kind === 'before' || kind === 'both') interruptBefore.push(nodeId);
    if (kind === 'after' || kind === 'both') interruptAfter.push(nodeId);
  }
  return { interruptBefore, interruptAfter };
}

export function hasBreakpoint(breakpoints: BreakpointMap, nodeId: string): boolean {
  return breakpoints[nodeId] !== undefined;
}

export function toggleBreakpoint(
  breakpoints: BreakpointMap,
  nodeId: string,
  kind: BreakpointKind,
): BreakpointMap {
  return { ...breakpoints, [nodeId]: kind };
}

export function clearBreakpoint(breakpoints: BreakpointMap, nodeId: string): BreakpointMap {
  if (breakpoints[nodeId] === undefined) return breakpoints;
  return Object.fromEntries(Object.entries(breakpoints).filter(([key]) => key !== nodeId));
}

export function nextBreakpointKind(
  current: BreakpointKind | undefined,
  aspect: 'before' | 'after',
): BreakpointKind | 'clear' {
  if (aspect === 'before') {
    if (current === 'before' || current === 'both') return current === 'both' ? 'after' : 'clear';
    return current === 'after' ? 'both' : 'before';
  }
  if (current === 'after' || current === 'both') return current === 'both' ? 'before' : 'clear';
  return current === 'before' ? 'both' : 'after';
}
