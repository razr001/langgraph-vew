import type { DebuggerStatus } from '@/lib/debugger';

export interface StopDecision {
  readonly cancelUpstream: boolean;
  readonly emitCancelled: boolean;
}

/**
 * Decides how to stop a run for a given debugger status.
 *
 * Only an actively streaming run (`running` / `reconnecting`) needs an
 * upstream cancel; an `interrupted` run already closed its stream and the
 * LangGraph cancel endpoint rejects it (surfacing as a 502), so it is abandoned
 * locally instead. Either way the run transitions to `cancelled` locally.
 */
export function decideStop(status: DebuggerStatus): StopDecision {
  switch (status) {
    case 'running':
    case 'reconnecting':
      return { cancelUpstream: true, emitCancelled: true };
    case 'interrupted':
    case 'cancelling':
      return { cancelUpstream: false, emitCancelled: true };
    default:
      return { cancelUpstream: false, emitCancelled: false };
  }
}
