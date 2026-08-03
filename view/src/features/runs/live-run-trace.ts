import type { DebuggerEvent, DebuggerStatus } from '@/lib/debugger';

import { buildInteractionTurns } from './interaction-trace-model';

// A checkpoint breakpoint streams `updates` only (the `events` mode disables
// checkpoint interrupts), so the live `runEvents` can contain only the input
// (`__start__`) while the actual graph output exists in checkpoint history. A
// live run is "sparse" when it has produced no renderable output while
// breakpoints are active. Paused and terminal runs are also reconciled with
// checkpoint history, even when some live output exists, so the final trace is
// the canonical graph-node path rather than a potentially partial event stream.
export function isLiveRunSparse(params: {
  readonly runEvents: readonly DebuggerEvent[];
  readonly status: DebuggerStatus;
  readonly hasBreakpoints: boolean;
}): boolean {
  if (
    params.status === 'interrupted' ||
    params.status === 'completed' ||
    params.status === 'failed' ||
    params.status === 'cancelled'
  ) {
    return true;
  }
  const hasRenderableOutput = buildInteractionTurns(params.runEvents).some((turn) =>
    turn.steps.some((step) => step.role !== 'human'),
  );
  if (hasRenderableOutput) return false;
  return params.hasBreakpoints;
}

export function shouldLoadThreadHistory(params: {
  readonly connectionId: string | undefined;
  readonly activeThreadId: string | undefined;
  readonly isHistoricalThread: boolean;
  readonly liveRunSparse: boolean;
}): boolean {
  return (
    params.connectionId !== undefined &&
    params.activeThreadId !== undefined &&
    (params.isHistoricalThread || params.liveRunSparse)
  );
}

export function shouldPollThreadHistory(params: {
  readonly liveRunSparse: boolean;
  readonly status: DebuggerStatus;
}): boolean {
  return params.liveRunSparse && params.status === 'running';
}

function hasRenderableInteraction(events: readonly DebuggerEvent[]): boolean {
  return buildInteractionTurns(events).length > 0;
}

function latestRunId(events: readonly DebuggerEvent[]): string | undefined {
  return [...events].reverse().find((event) => event.type === 'run.started')?.runId;
}

function latestTurnStepCount(events: readonly DebuggerEvent[]): number {
  return buildInteractionTurns(events).at(-1)?.steps.length ?? 0;
}

export function selectHistoricalRunEvents(params: {
  readonly stateEvents: readonly DebuggerEvent[];
  readonly checkpointEvents: readonly DebuggerEvent[];
}): readonly DebuggerEvent[] {
  return hasRenderableInteraction(params.checkpointEvents)
    ? params.checkpointEvents
    : params.stateEvents;
}

// Selects the events that drive the Interact trace. Historical threads always
// use the reconstructed history. A sparse or terminal live run uses history
// only after it contains the current run, preventing stale checkpoints from
// replacing a newly submitted __start__. Otherwise the live stream stays visible.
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
  const currentRunId = latestRunId(runEvents);
  const historyContainsCurrentRun =
    currentRunId !== undefined &&
    historicalEvents.some((event) => event.type === 'run.started' && event.runId === currentRunId);
  const historyHasCaughtUp =
    latestTurnStepCount(historicalEvents) >= latestTurnStepCount(runEvents);
  return liveRunSparse && historyContainsCurrentRun && historyHasCaughtUp
    ? historicalEvents
    : runEvents;
}
