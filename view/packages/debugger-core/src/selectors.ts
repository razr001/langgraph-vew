import type { DebuggerCheckpoint, DebuggerState } from './types.js';

export function selectActiveNodeIds(state: DebuggerState): readonly string[] {
  return Object.values(state.nodes)
    .filter((node) => node.status === 'running' || node.status === 'interrupted')
    .map((node) => node.nodeId);
}

export function selectLatestCheckpoint(state: DebuggerState): DebuggerCheckpoint | undefined {
  return state.checkpoints.at(-1);
}

export function selectCanCancel(state: DebuggerState): boolean {
  return ['running', 'interrupted', 'reconnecting'].includes(state.status);
}
