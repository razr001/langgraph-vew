export type DebuggerStatus =
  | 'idle'
  | 'running'
  | 'interrupted'
  | 'reconnecting'
  | 'cancelling'
  | 'completed'
  | 'cancelled'
  | 'failed';

export type NodeExecutionStatus = 'running' | 'completed' | 'interrupted' | 'failed';

export interface NodeExecutionState {
  readonly nodeId: string;
  readonly status: NodeExecutionStatus;
}

export interface DebuggerCheckpoint {
  readonly checkpointId: string;
  readonly nodeId: string;
  readonly sequence: number;
}

export interface DebuggerInterrupt {
  readonly interruptId?: string | undefined;
  readonly value: unknown;
  readonly namespace: readonly string[];
  readonly resumable?: boolean | undefined;
  readonly when?: string | undefined;
  readonly taskId?: string | undefined;
  readonly nodeId: string;
}

export interface DebuggerDiagnostic {
  readonly code: 'ILLEGAL_TRANSITION';
  readonly eventType: DebuggerEvent['type'];
  readonly fromStatus: DebuggerStatus;
  readonly sequence: number;
}

export interface DebuggerFailure {
  readonly code: string;
  readonly message: string;
}

export interface DebuggerState {
  readonly status: DebuggerStatus;
  readonly runId?: string | undefined;
  readonly threadId?: string | undefined;
  readonly cursor: number;
  readonly appliedEventIds: readonly string[];
  readonly nodes: Readonly<Record<string, NodeExecutionState>>;
  readonly checkpoints: readonly DebuggerCheckpoint[];
  readonly pendingInterrupts: readonly DebuggerInterrupt[];
  readonly diagnostics: readonly DebuggerDiagnostic[];
  readonly failure?: DebuggerFailure | undefined;
  readonly reconnectFrom?: 'running' | 'interrupted' | 'cancelling' | undefined;
}

interface EventEnvelope {
  readonly eventId: string;
  readonly sequence: number;
  readonly payload?: unknown;
}

export type DebuggerEvent =
  | (EventEnvelope & {
      readonly type: 'run.started';
      readonly runId: string;
      readonly threadId: string;
    })
  | (EventEnvelope & { readonly type: 'node.started'; readonly nodeId: string })
  | (EventEnvelope & { readonly type: 'node.completed'; readonly nodeId: string })
  | (EventEnvelope & {
      readonly type: 'checkpoint.reached';
      readonly checkpointId: string;
      readonly nodeId: string;
    })
  | (EventEnvelope & {
      readonly type: 'run.interrupted';
      readonly checkpointId?: string | undefined;
      readonly interrupts: readonly DebuggerInterrupt[];
      readonly nodeId: string;
    })
  | (EventEnvelope & { readonly type: 'run.resumed' })
  | (EventEnvelope & { readonly type: 'stream.disconnected'; readonly reason: string })
  | (EventEnvelope & { readonly type: 'stream.reconnected' })
  | (EventEnvelope & { readonly type: 'run.cancel.requested' })
  | (EventEnvelope & { readonly type: 'run.cancelled' })
  | (EventEnvelope & { readonly type: 'run.completed' })
  | (EventEnvelope & {
      readonly type: 'run.failed';
      readonly code: string;
      readonly message: string;
      readonly nodeId?: string | undefined;
    });
