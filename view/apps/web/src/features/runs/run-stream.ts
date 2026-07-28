import type { DebuggerEvent } from '@langgraph-view/debugger-core';

export interface SseFrame {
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
    const data: string[] = [];
    for (const line of block.split(/\r?\n/u)) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
    }
    if (data.length === 0) return [];
    const raw = data.join('\n');
    try {
      return [{ event, data: JSON.parse(raw) as unknown }];
    } catch {
      return [{ event, data: raw }];
    }
  });
  return { frames, remainder };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function createRunEventMapper(threadId: string) {
  let sequence = 0;
  let runId = 'pending';

  return {
    map(frame: SseFrame): DebuggerEvent | undefined {
      if (frame.event === 'metadata' && isRecord(frame.data)) {
        runId = typeof frame.data.run_id === 'string' ? frame.data.run_id : runId;
        sequence += 1;
        return {
          type: 'run.started',
          eventId: `stream-${String(sequence)}`,
          sequence,
          runId,
          threadId,
          payload: frame.data,
        };
      }
      if (frame.event === 'events' && isRecord(frame.data)) {
        const event = frame.data.event;
        const name = frame.data.name;
        if ((event === 'on_chain_start' || event === 'on_chain_end') && typeof name === 'string') {
          sequence += 1;
          return event === 'on_chain_start'
            ? {
                type: 'node.started',
                eventId: `stream-${String(sequence)}`,
                sequence,
                nodeId: name,
                payload: frame.data,
              }
            : {
                type: 'node.completed',
                eventId: `stream-${String(sequence)}`,
                sequence,
                nodeId: name,
                payload: frame.data,
              };
        }
      }
      if (frame.event === 'error') {
        sequence += 1;
        const data = isRecord(frame.data) ? frame.data : {};
        return {
          type: 'run.failed',
          eventId: `stream-${String(sequence)}`,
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
          eventId: `stream-${String(sequence)}`,
          sequence,
        };
      }
      return undefined;
    },
  };
}
