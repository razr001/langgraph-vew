import type { NodeExecutionState } from '@/lib/debugger';
import type { ThreadState } from '@/lib/langgraph-client';

export function deriveThreadNodeStates(
  state: ThreadState | undefined,
  paused = false,
): Readonly<Record<string, NodeExecutionState>> {
  if (!state) return {};

  const interruptedNodeIds = new Set(
    state.tasks
      .filter((task) => task.interrupts.length > 0)
      .map((task) => task.nodeName)
      .filter((nodeId): nodeId is string => nodeId !== undefined),
  );
  const currentNodeIds = new Set([...state.nextNodeIds, ...interruptedNodeIds]);
  if (currentNodeIds.size === 0) {
    return {
      __end__: {
        nodeId: '__end__',
        status: 'completed',
      },
    };
  }

  return Object.fromEntries(
    [...currentNodeIds].map((nodeId) => [
      nodeId,
      {
        nodeId,
        status: interruptedNodeIds.has(nodeId) || paused ? 'interrupted' : 'running',
      },
    ]),
  );
}
