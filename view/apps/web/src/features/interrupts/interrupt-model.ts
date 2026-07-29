import type { ThreadState } from '@langgraph-view/langgraph-client';

export interface PendingInterrupt {
  readonly interruptId?: string | undefined;
  readonly nodeId: string;
  readonly value: unknown;
}

export interface InterruptSnapshot {
  readonly checkpointId: string;
  readonly state: ThreadState['values'];
  readonly interrupts: readonly PendingInterrupt[];
}

export interface InterruptResumeValue {
  readonly interruptId?: string | undefined;
  readonly value: unknown;
}

export function createInterruptSnapshot(state: ThreadState): InterruptSnapshot | undefined {
  const checkpointId = state.checkpoint.checkpointId;
  if (!checkpointId) return undefined;
  const taskInterrupts = state.tasks.flatMap((task) =>
    task.interrupts.map((interrupt) => ({
      interruptId: interrupt.interruptId,
      nodeId: task.nodeName ?? '__interrupt__',
      value: interrupt.value,
    })),
  );
  const interrupts =
    taskInterrupts.length > 0
      ? taskInterrupts
      : state.interrupts.map((interrupt) => ({
          interruptId: interrupt.interruptId,
          nodeId: state.nextNodeIds[0] ?? '__interrupt__',
          value: interrupt.value,
        }));
  return interrupts.length > 0
    ? {
        checkpointId,
        state: state.values,
        interrupts,
      }
    : undefined;
}
