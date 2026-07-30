import type { DebuggerEvent, DebuggerStatus } from '@langgraph-view/debugger-core';

function hasNodeLifecycleEvent(events: readonly DebuggerEvent[]): boolean {
  return events.some((event) => event.type === 'node.started' || event.type === 'node.completed');
}

// A checkpoint breakpoint streams `updates` only (the `events` mode disables
// checkpoint interrupts), so the live `runEvents` carry no node-lifecycle
// frames and the Interact trace would be empty. A live run is "sparse" when it
// has produced no node events and either breakpoints are active or the run has
// reached a paused/terminal state. For sparse runs the trace is reconstructed
// from the polled thread state instead of the empty stream events.
export function isLiveRunSparse(params: {
  readonly runEvents: readonly DebuggerEvent[];
  readonly status: DebuggerStatus;
  readonly hasBreakpoints: boolean;
}): boolean {
  if (hasNodeLifecycleEvent(params.runEvents)) return false;
  return (
    params.hasBreakpoints ||
    params.status === 'interrupted' ||
    params.status === 'completed' ||
    params.status === 'failed' ||
    params.status === 'cancelled'
  );
}

// Selects the events that drive the Interact trace. Historical threads always
// use the reconstructed history; a sparse live run uses it too once thread state
// is available; otherwise the live run's stream events are used.
export function selectVisibleRunEvents(params: {
  readonly activeThreadId: string | undefined;
  readonly liveThreadId: string | undefined;
  readonly runEvents: readonly DebuggerEvent[];
  readonly historicalEvents: readonly DebuggerEvent[];
  readonly liveRunSparse: boolean;
}): readonly DebuggerEvent[] {
  const { activeThreadId, liveThreadId, runEvents, historicalEvents, liveRunSparse } = params;
  if (activeThreadId === undefined) return [];
  if (activeThreadId !== liveThreadId) return historicalEvents;
  return liveRunSparse && historicalEvents.length > 0 ? historicalEvents : runEvents;
}
