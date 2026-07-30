import type { DebuggerEvent } from '@langgraph-view/debugger-core';

export interface SseFrame {
  readonly id?: string | undefined;
  readonly event: string;
  readonly data: unknown;
}

export function parseSseFrames(input: string): {
  readonly frames: readonly SseFrame[];
  readonly remainder: string;
} {
  const blocks = input.split(/\r?\n\r?\n/u);
  const remainder = blocks.pop() ?? '';
  const frames = blocks.flatMap((block) => {
    let event = 'message';
    let id: string | undefined;
    const data: string[] = [];
    for (const line of block.split(/\r?\n/u)) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      if (line.startsWith('id:')) id = line.slice(3).trim();
      if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
    }
    if (data.length === 0) return [];
    const raw = data.join('\n');
    try {
      return [{ ...(id ? { id } : {}), event, data: JSON.parse(raw) as unknown }];
    } catch {
      return [{ ...(id ? { id } : {}), event, data: raw }];
    }
  });
  return { frames, remainder };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function createRunEventMapper(threadId: string, initialSequence = 0) {
  let sequence = initialSequence;
  let runId = 'pending';
  let activeNodeId = '__interrupt__';
  let latestUpdate: unknown;
  const seenFrameIds = new Set<string>();

  return {
    complete(): DebuggerEvent {
      sequence += 1;
      return {
        type: 'run.completed',
        eventId: `stream-${String(sequence)}`,
        sequence,
        payload: latestUpdate,
      };
    },
    control(type: 'run.cancel.requested' | 'run.cancelled'): DebuggerEvent {
      sequence += 1;
      return {
        type,
        eventId: `control-${String(sequence)}`,
        sequence,
      };
    },
    interrupt(checkpointId: string, nodeId: string): DebuggerEvent {
      sequence += 1;
      return {
        type: 'run.interrupted',
        checkpointId,
        interrupts: [],
        eventId: `control-${String(sequence)}`,
        nodeId,
        sequence,
      };
    },
    map(frame: SseFrame): DebuggerEvent | undefined {
      // Checkpoint interrupts (interrupt_before/after) can share an SSE id
      // with the preceding node update (the server tags both with the same
      // step id). Never dedup them, or an after-breakpoint / resume pause is
      // missed and the run looks complete.
      const isCheckpointInterrupt =
        frame.event === 'updates' &&
        isRecord(frame.data) &&
        Array.isArray(frame.data.__interrupt__);
      if (!isCheckpointInterrupt && frame.id && seenFrameIds.has(frame.id)) {
        return undefined;
      }
      if (frame.id) seenFrameIds.add(frame.id);
      if (frame.event === 'metadata' && isRecord(frame.data)) {
        runId = typeof frame.data.run_id === 'string' ? frame.data.run_id : runId;
        const eventId = frame.id
          ? `upstream-${runId}-${frame.id}`
          : `stream-${String(sequence + 1)}`;
        sequence += 1;
        return {
          type: 'run.started',
          eventId,
          sequence,
          runId,
          threadId,
          payload: frame.data,
        };
      }
      const eventId = frame.id ? `upstream-${runId}-${frame.id}` : `stream-${String(sequence + 1)}`;
      if (frame.event === 'events' && isRecord(frame.data)) {
        const event = frame.data.event;
        const name = frame.data.name;
        const isStart =
          event === 'on_chain_start' ||
          event === 'on_chat_model_start' ||
          event === 'on_tool_start';
        const isEnd =
          event === 'on_chain_end' || event === 'on_chat_model_end' || event === 'on_tool_end';
        if ((isStart || isEnd) && typeof name === 'string') {
          if (event === 'on_chain_start') activeNodeId = name;
          sequence += 1;
          return isStart
            ? {
                type: 'node.started',
                eventId,
                sequence,
                nodeId: name,
                payload: frame.data,
              }
            : {
                type: 'node.completed',
                eventId,
                sequence,
                nodeId: name,
                payload: frame.data,
              };
        }
      }
      if (frame.event === 'updates' && isRecord(frame.data)) {
        const interrupts = frame.data.__interrupt__;
        // A checkpoint pause (interrupt_before / interrupt_after) signals as an
        // `__interrupt__` array that may be empty (no resume value), whereas a
        // value-based interrupt() populates it. Either way the run has paused,
        // so emit `run.interrupted` whenever the key is present as an array.
        if (Array.isArray(interrupts)) {
          const normalized = interrupts.flatMap((interrupt) => {
            if (!isRecord(interrupt)) return [];
            return [
              {
                interruptId: typeof interrupt.id === 'string' ? interrupt.id : undefined,
                value: interrupt.value,
                namespace: Array.isArray(interrupt.ns)
                  ? interrupt.ns.filter((item): item is string => typeof item === 'string')
                  : [],
                resumable:
                  typeof interrupt.resumable === 'boolean' ? interrupt.resumable : undefined,
                when: typeof interrupt.when === 'string' ? interrupt.when : undefined,
                nodeId: activeNodeId,
              },
            ];
          });
          sequence += 1;
          return {
            type: 'run.interrupted',
            eventId,
            interrupts: normalized,
            nodeId: activeNodeId,
            sequence,
            payload: frame.data,
          };
        }
        latestUpdate = frame.data;
      }
      if (frame.event === 'error') {
        sequence += 1;
        const data = isRecord(frame.data) ? frame.data : {};
        return {
          type: 'run.failed',
          eventId,
          sequence,
          code: typeof data.error === 'string' ? data.error : 'UPSTREAM_STREAM_FAILED',
          message: typeof data.message === 'string' ? data.message : 'The run stream failed.',
          payload: frame.data,
        };
      }
      if (frame.event === 'end') {
        sequence += 1;
        return {
          type: 'run.completed',
          eventId,
          sequence,
          payload: latestUpdate,
        };
      }
      return undefined;
    },
  };
}
