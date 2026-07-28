import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import type { CapabilitySet } from '@langgraph-view/langgraph-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CheckpointHistory, type CheckpointView } from './checkpoint-history.js';
import { CheckpointActions, type CheckpointAction } from './checkpoint-actions.js';
import { StateEditor } from './state-editor.js';
import { StateDiff } from './state-diff.js';
import { createRunEventMapper, parseSseFrames } from '../runs/run-stream.js';

export function CheckpointPanel({
  connectionId,
  assistantId,
  capabilities,
  onEvent,
  onThreadChange,
  threadId,
}: {
  readonly assistantId?: string | undefined;
  readonly capabilities?: CapabilitySet | undefined;
  readonly connectionId: string;
  readonly onEvent?: (event: DebuggerEvent) => void;
  readonly onThreadChange?: (threadId: string) => void;
  readonly threadId: string;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string>();
  const [resultThreadId, setResultThreadId] = useState<string>();
  const query = useQuery({
    queryKey: ['checkpoints', connectionId, threadId],
    queryFn: async () => {
      const response = await fetch(
        `/api/connections/${connectionId}/threads/${threadId}/checkpoints`,
      );
      if (!response.ok) throw new Error('CHECKPOINTS_FAILED');
      return ((await response.json()) as { data: readonly CheckpointView[] }).data;
    },
  });
  const graphSchema = useQuery({
    queryKey: ['graph-schema', connectionId, assistantId],
    queryFn: async () => {
      const response = await fetch(
        `/api/connections/${connectionId}/graphs/${assistantId ?? ''}/schema`,
      );
      if (!response.ok) throw new Error('GRAPH_SCHEMA_FAILED');
      return (
        (await response.json()) as {
          data: { state: Readonly<Record<string, unknown>> };
        }
      ).data;
    },
    enabled: assistantId !== undefined,
  });
  useEffect(() => {
    setSelectedId(query.data?.[0]?.checkpointId);
  }, [query.data]);

  const checkpoints = query.data ?? [];
  const selected = checkpoints.find((checkpoint) => checkpoint.checkpointId === selectedId);
  const parent = checkpoints.find(
    (checkpoint) => checkpoint.checkpointId === selected?.parentCheckpointId,
  );
  const mutation = useMutation({
    mutationFn: async ({
      action,
      values,
    }: {
      readonly action: CheckpointAction | 'update';
      readonly values?: unknown;
    }) => {
      if (!selected) throw new Error('CHECKPOINT_REQUIRED');
      if (action === 'update') {
        const response = await fetch(
          `/api/connections/${connectionId}/threads/${threadId}/checkpoints/${selected.checkpointId}/state`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ values }),
          },
        );
        if (!response.ok) throw new Error('STATE_UPDATE_FAILED');
        return ((await response.json()) as { data: { threadId: string } }).data.threadId;
      }
      if (action === 'fork') {
        const response = await fetch(`/api/connections/${connectionId}/threads/${threadId}/fork`, {
          method: 'POST',
        });
        if (!response.ok) throw new Error('FORK_FAILED');
        return ((await response.json()) as { data: { threadId: string } }).data.threadId;
      }
      if (!assistantId) throw new Error('ASSISTANT_REQUIRED');
      const response = await fetch(`/api/connections/${connectionId}/checkpoint-runs/stream`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action,
          assistantId,
          checkpointId: selected.checkpointId,
          threadId,
        }),
      });
      if (!response.ok || !response.body) throw new Error('CHECKPOINT_RUN_FAILED');
      const mapper = createRunEventMapper(threadId);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let remainder = '';
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        const parsed = parseSseFrames(remainder + decoder.decode(chunk.value, { stream: true }));
        remainder = parsed.remainder;
        for (const frame of parsed.frames) {
          const event = mapper.map(frame);
          if (event) onEvent?.(event);
        }
      }
      return threadId;
    },
    onSuccess: async (nextThreadId) => {
      setResultThreadId(nextThreadId);
      onThreadChange?.(nextThreadId);
      await queryClient.invalidateQueries({ queryKey: ['checkpoints', connectionId] });
    },
  });
  if (query.isPending) {
    return <p className="p-4 text-xs text-muted-foreground">{t('checkpoint.loading')}</p>;
  }
  if (query.isError) {
    return (
      <p className="p-4 text-xs text-red-600" role="alert">
        {t('checkpoint.error')}
      </p>
    );
  }
  return (
    <div className="space-y-4 border-t p-4">
      <CheckpointHistory
        checkpoints={checkpoints}
        onSelect={setSelectedId}
        selectedCheckpointId={selectedId}
      />
      {selected ? <StateDiff after={selected.values} before={parent?.values ?? {}} /> : null}
      {selected && capabilities?.stateUpdate.supported ? (
        <StateEditor
          {...(graphSchema.data?.state === undefined ? {} : { schema: graphSchema.data.state })}
          initialValue={selected.values}
          onSubmit={(values) => {
            mutation.mutate({ action: 'update', values });
          }}
        />
      ) : null}
      {selected && assistantId && capabilities ? (
        <CheckpointActions
          onAction={(action) => {
            mutation.mutate({ action });
          }}
          supported={{
            fork: capabilities.fork.supported,
            replay: capabilities.replay.supported,
            resume: capabilities.resume.supported,
          }}
        />
      ) : null}
      {mutation.isError ? (
        <p className="text-xs text-red-600" role="alert">
          {t('checkpoint.mutationError')}
        </p>
      ) : null}
      {resultThreadId ? (
        <p className="text-xs text-emerald-700" role="status">
          {t('checkpoint.lineage', { threadId: resultThreadId })}
        </p>
      ) : null}
    </div>
  );
}
