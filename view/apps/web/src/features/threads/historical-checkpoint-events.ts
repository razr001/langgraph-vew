import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import type { LangGraphInterrupt } from '@langgraph-view/langgraph-client';

export interface HistoricalCheckpointTask {
  readonly taskId: string;
  readonly nodeName?: string | undefined;
  readonly interrupts: readonly LangGraphInterrupt[];
  readonly result?: unknown;
}

export interface HistoricalCheckpoint {
  readonly checkpointId: string;
  readonly createdAt: string;
  readonly values: unknown;
  readonly nextNodeIds: readonly string[];
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly tasks: readonly HistoricalCheckpointTask[];
}

function metadataString(
  metadata: Readonly<Record<string, unknown>>,
  key: string,
): string | undefined {
  const value = metadata[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function buildHistoricalCheckpointEvents(
  threadId: string,
  checkpoints: readonly HistoricalCheckpoint[],
): readonly DebuggerEvent[] {
  const ordered = [...checkpoints].sort(
    (left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt),
  );
  const runs = new Map<string, HistoricalCheckpoint[]>();
  for (const [index, checkpoint] of ordered.entries()) {
    const runId =
      metadataString(checkpoint.metadata, 'run_id') ??
      `history-${threadId}-run-${String(index + 1)}`;
    const run = runs.get(runId) ?? [];
    run.push(checkpoint);
    runs.set(runId, run);
  }

  const events: DebuggerEvent[] = [];
  let sequence = 0;
  const eventId = () => `history-${threadId}-checkpoint-event-${String(++sequence)}`;

  for (const [runId, runCheckpoints] of runs) {
    events.push({
      type: 'run.started',
      eventId: eventId(),
      sequence,
      runId,
      threadId,
    });

    const inputCheckpoint = runCheckpoints.find(
      (checkpoint) => checkpoint.metadata.source === 'input',
    );
    const input =
      inputCheckpoint?.tasks.find((task) => task.nodeName === '__start__')?.result ??
      inputCheckpoint?.values;
    if (input !== undefined) {
      events.push({
        type: 'node.started',
        eventId: eventId(),
        sequence,
        nodeId: '__start__',
        payload: {
          event: 'on_chain_start',
          name: '__start__',
          run_id: runId,
          parent_ids: [],
          data: { input },
        },
      });
    }

    let interruptedTask:
      { readonly nodeId: string; readonly task: HistoricalCheckpointTask } | undefined;
    const seenTasks = new Set<string>();
    for (const checkpoint of runCheckpoints) {
      for (const task of checkpoint.tasks) {
        if (task.nodeName === '__start__' || seenTasks.has(task.taskId)) continue;
        seenTasks.add(task.taskId);
        const nodeId = task.nodeName ?? task.taskId;
        const spanId = `${runId}:${task.taskId}`;
        if (task.result !== undefined && task.result !== null) {
          events.push({
            type: 'node.completed',
            eventId: eventId(),
            sequence,
            nodeId,
            payload: {
              event: 'on_chain_end',
              name: nodeId,
              run_id: spanId,
              parent_ids: [runId],
              data: { output: task.result },
            },
          });
        } else {
          events.push({
            type: 'node.started',
            eventId: eventId(),
            sequence,
            nodeId,
            payload: {
              event: 'on_chain_start',
              name: nodeId,
              run_id: spanId,
              parent_ids: [runId],
              data: { input: checkpoint.values },
            },
          });
        }
        if (task.interrupts.length > 0) interruptedTask = { nodeId, task };
      }
    }

    if (interruptedTask) {
      events.push({
        type: 'run.interrupted',
        eventId: eventId(),
        sequence,
        nodeId: interruptedTask.nodeId,
        interrupts: interruptedTask.task.interrupts.map((interrupt) => ({
          ...interrupt,
          nodeId: interruptedTask.nodeId,
          taskId: interruptedTask.task.taskId,
        })),
      });
      continue;
    }

    const output = runCheckpoints.at(-1)?.values;
    events.push({
      type: 'node.completed',
      eventId: eventId(),
      sequence,
      nodeId: '__end__',
      payload: {
        event: 'on_chain_end',
        name: '__end__',
        run_id: runId,
        parent_ids: [],
        data: { output },
      },
    });
    events.push({ type: 'run.completed', eventId: eventId(), sequence });
  }

  return events;
}
