export type DebuggerSessionId = string & {
  readonly __brand: 'DebuggerSessionId';
};

export { createDebuggerState, reduceDebuggerState } from './reducer';
export { selectActiveNodeIds, selectCanCancel, selectLatestCheckpoint } from './selectors';
export {
  diffState,
  diffStateTree,
  type StateDiffEntry,
  type StateDiffTreeNode,
} from './state-diff';
export type {
  DebuggerCheckpoint,
  DebuggerDiagnostic,
  DebuggerEvent,
  DebuggerFailure,
  DebuggerInterrupt,
  DebuggerState,
  DebuggerStatus,
  NodeExecutionState,
  NodeExecutionStatus,
} from './types';
