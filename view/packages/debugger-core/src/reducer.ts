import type {
  DebuggerCheckpoint,
  DebuggerEvent,
  DebuggerState,
  DebuggerStatus,
  NodeExecutionState,
} from './types.js';

export function createDebuggerState(options: { readonly cursor?: number } = {}): DebuggerState {
  return {
    status: 'idle',
    cursor: options.cursor ?? 0,
    appliedEventIds: [],
    nodes: {},
    checkpoints: [],
    pendingInterrupts: [],
    diagnostics: [],
  };
}

function isStatus(state: DebuggerState, allowed: readonly DebuggerStatus[]): boolean {
  return allowed.includes(state.status);
}

function applyEnvelope(state: DebuggerState, event: DebuggerEvent): DebuggerState {
  return {
    ...state,
    cursor: event.sequence,
    appliedEventIds: [...state.appliedEventIds, event.eventId],
  };
}

function illegalTransition(state: DebuggerState, event: DebuggerEvent): DebuggerState {
  const next = applyEnvelope(state, event);
  return {
    ...next,
    diagnostics: [
      ...next.diagnostics,
      {
        code: 'ILLEGAL_TRANSITION',
        eventType: event.type,
        fromStatus: state.status,
        sequence: event.sequence,
      },
    ],
  };
}

function withNode(
  state: DebuggerState,
  nodeId: string,
  status: NodeExecutionState['status'],
): DebuggerState {
  return {
    ...state,
    nodes: { ...state.nodes, [nodeId]: { nodeId, status } },
  };
}

function withCheckpoint(state: DebuggerState, checkpoint: DebuggerCheckpoint): DebuggerState {
  if (state.checkpoints.some((item) => item.checkpointId === checkpoint.checkpointId)) return state;
  return { ...state, checkpoints: [...state.checkpoints, checkpoint] };
}

function resumeInterruptedNodes(state: DebuggerState): DebuggerState {
  return {
    ...state,
    nodes: Object.fromEntries(
      Object.entries(state.nodes).map(([nodeId, node]) => [
        nodeId,
        node.status === 'interrupted' ? { ...node, status: 'running' as const } : node,
      ]),
    ),
  };
}

function completeActiveNodes(state: DebuggerState): DebuggerState {
  return {
    ...state,
    nodes: Object.fromEntries(
      Object.entries(state.nodes).map(([nodeId, node]) => [
        nodeId,
        node.status === 'running' || node.status === 'interrupted'
          ? { ...node, status: 'completed' as const }
          : node,
      ]),
    ),
  };
}

export function reduceDebuggerState(state: DebuggerState, event: DebuggerEvent): DebuggerState {
  if (event.sequence !== state.cursor + 1 || state.appliedEventIds.includes(event.eventId)) {
    return state;
  }

  const next = applyEnvelope(state, event);
  switch (event.type) {
    case 'run.started':
      return isStatus(state, ['idle', 'interrupted'])
        ? resumeInterruptedNodes({
            ...next,
            status: 'running',
            runId: event.runId,
            threadId: event.threadId,
            pendingInterrupts: [],
          })
        : illegalTransition(state, event);
    case 'node.started':
      return state.status === 'running'
        ? withNode(next, event.nodeId, 'running')
        : illegalTransition(state, event);
    case 'node.completed':
      return state.status === 'running' && state.nodes[event.nodeId]?.status === 'running'
        ? withNode(next, event.nodeId, 'completed')
        : illegalTransition(state, event);
    case 'checkpoint.reached':
      return state.status === 'running'
        ? withCheckpoint(next, {
            checkpointId: event.checkpointId,
            nodeId: event.nodeId,
            sequence: event.sequence,
          })
        : illegalTransition(state, event);
    case 'run.interrupted': {
      if (state.status !== 'running') return illegalTransition(state, event);
      const interrupted = withNode(
        { ...next, status: 'interrupted', pendingInterrupts: event.interrupts },
        event.nodeId,
        'interrupted',
      );
      return event.checkpointId
        ? withCheckpoint(interrupted, {
            checkpointId: event.checkpointId,
            nodeId: event.nodeId,
            sequence: event.sequence,
          })
        : interrupted;
    }
    case 'run.resumed':
      return state.status === 'interrupted'
        ? resumeInterruptedNodes({ ...next, status: 'running', pendingInterrupts: [] })
        : illegalTransition(state, event);
    case 'stream.disconnected':
      return isStatus(state, ['running', 'interrupted', 'cancelling'])
        ? {
            ...next,
            status: 'reconnecting',
            reconnectFrom: state.status as 'running' | 'interrupted' | 'cancelling',
          }
        : illegalTransition(state, event);
    case 'stream.reconnected':
      return state.status === 'reconnecting' && state.reconnectFrom
        ? { ...next, status: state.reconnectFrom, reconnectFrom: undefined }
        : illegalTransition(state, event);
    case 'run.cancel.requested':
      return isStatus(state, ['running', 'interrupted', 'reconnecting'])
        ? { ...next, status: 'cancelling' }
        : illegalTransition(state, event);
    case 'run.cancelled':
      return isStatus(state, ['running', 'interrupted', 'reconnecting', 'cancelling'])
        ? { ...next, status: 'cancelled', pendingInterrupts: [], reconnectFrom: undefined }
        : illegalTransition(state, event);
    case 'run.completed':
      return state.status === 'running'
        ? withNode(completeActiveNodes({ ...next, status: 'completed' }), '__end__', 'completed')
        : illegalTransition(state, event);
    case 'run.failed': {
      if (!isStatus(state, ['running', 'interrupted', 'reconnecting', 'cancelling'])) {
        return illegalTransition(state, event);
      }
      const failed = {
        ...next,
        status: 'failed' as const,
        failure: { code: event.code, message: event.message },
        pendingInterrupts: [],
        reconnectFrom: undefined,
      };
      return event.nodeId ? withNode(failed, event.nodeId, 'failed') : failed;
    }
  }
}
