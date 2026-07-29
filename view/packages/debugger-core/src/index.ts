export type DebuggerSessionId = string & {
  readonly __brand: 'DebuggerSessionId';
};

export { createDebuggerState, reduceDebuggerState } from './reducer.js';
export { selectActiveNodeIds, selectCanCancel, selectLatestCheckpoint } from './selectors.js';
export {
  diffState,
  diffStateTree,
  type StateDiffEntry,
  type StateDiffTreeNode,
} from './state-diff.js';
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
} from './types.js';
