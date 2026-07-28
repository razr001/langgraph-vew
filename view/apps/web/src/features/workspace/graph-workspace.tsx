import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DebuggerEvent, NodeExecutionState } from '@langgraph-view/debugger-core';
import type { CapabilitySet } from '@langgraph-view/langgraph-client';

import { highlightGraphNodes, layoutGraph, type GraphTopologyDto } from '../graphs/graph-layout.js';
import { RunInspector } from '../runs/run-inspector.js';
import { CheckpointPanel } from '../debugger/checkpoint-panel.js';

const GraphCanvas = lazy(async () => {
  const module = await import('../graphs/graph-canvas.js');
  return { default: module.GraphCanvas };
});

interface AssistantDto {
  readonly assistantId: string;
  readonly name: string;
}
interface WorkspaceDto {
  readonly graphLayouts: Readonly<
    Record<string, Readonly<Record<string, { readonly x: number; readonly y: number }>>>
  >;
}

async function getJson<Value>(url: string): Promise<Value> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('REQUEST_FAILED');
  return ((await response.json()) as { data: Value }).data;
}

export function GraphWorkspace({
  capabilities,
  connectionId,
  nodeStates = {},
  onAssistantChange,
  onNodeSelect,
  onRunEvent,
  onThreadChange,
  selectedEvent,
  threadId,
}: {
  readonly capabilities?: CapabilitySet | undefined;
  readonly connectionId?: string | undefined;
  readonly nodeStates?: Readonly<Record<string, NodeExecutionState>>;
  readonly onAssistantChange?: (assistantId: string | undefined) => void;
  readonly onNodeSelect?: (nodeId: string) => void;
  readonly onRunEvent?: (event: DebuggerEvent) => void;
  readonly onThreadChange?: (threadId: string) => void;
  readonly selectedEvent?: DebuggerEvent | undefined;
  readonly threadId?: string | undefined;
}) {
  const { t } = useTranslation();
  const [assistantId, setAssistantId] = useState<string>();
  const [searchQuery, setSearchQuery] = useState('');
  const assistants = useQuery({
    queryKey: ['graphs', connectionId],
    queryFn: () =>
      getJson<readonly AssistantDto[]>(`/api/connections/${connectionId ?? ''}/graphs`),
    enabled: connectionId !== undefined,
  });
  useEffect(() => {
    setAssistantId(assistants.data?.[0]?.assistantId);
  }, [assistants.data]);
  useEffect(() => {
    onAssistantChange?.(assistantId);
  }, [assistantId, onAssistantChange]);

  const topology = useQuery({
    queryKey: ['graph-topology', connectionId, assistantId],
    queryFn: () =>
      getJson<GraphTopologyDto>(
        `/api/connections/${connectionId ?? ''}/graphs/${assistantId ?? ''}`,
      ),
    enabled: connectionId !== undefined && assistantId !== undefined,
  });
  const workspace = useQuery({
    queryKey: ['workspace'],
    queryFn: () => getJson<WorkspaceDto>('/api/workspace'),
  });
  const graph = useMemo(() => {
    const layout = topology.data ? layoutGraph(topology.data) : { nodes: [], edges: [] };
    const savedLayout = assistantId ? workspace.data?.graphLayouts[assistantId] : undefined;
    const searched = highlightGraphNodes(layout.nodes, searchQuery);
    return {
      ...layout,
      nodes: searched.map((node) => {
        const position = savedLayout?.[node.id] ?? node.position;
        const status = nodeStates[node.id]?.status;
        return status
          ? {
              ...node,
              position,
              className: `${node.className ?? ''} graph-node-${status}`.trim(),
            }
          : { ...node, position };
      }),
    };
  }, [assistantId, nodeStates, searchQuery, topology.data, workspace.data?.graphLayouts]);
  const message =
    assistants.isError || topology.isError
      ? t('graph.error')
      : connectionId
        ? t('graph.loading')
        : t('graph.connect');

  return (
    <div className="grid min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <section
        aria-label={t('workspace.graphs')}
        className="relative min-h-[32rem] overflow-hidden border-b bg-muted/35 lg:border-r lg:border-b-0"
      >
        {assistants.data?.length ? (
          <>
            <select
              aria-label={t('graph.select')}
              className="field-input absolute top-3 left-3 z-10 w-52 bg-card"
              onChange={(event) => {
                setAssistantId(event.target.value);
              }}
              value={assistantId}
            >
              {assistants.data.map((assistant) => (
                <option key={assistant.assistantId} value={assistant.assistantId}>
                  {assistant.name}
                </option>
              ))}
            </select>
            <label className="absolute top-3 right-3 z-10">
              <span className="sr-only">{t('toolbar.search')}</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground"
              />
              <input
                aria-label={t('toolbar.search')}
                className="field-input w-48 bg-card pl-8"
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                }}
                placeholder={t('toolbar.search')}
                type="search"
                value={searchQuery}
              />
            </label>
          </>
        ) : null}
        {graph.nodes.length ? (
          <Suspense fallback={<CanvasMessage message={t('graph.loading')} />}>
            <GraphCanvas
              edges={graph.edges}
              nodes={graph.nodes}
              onLayoutChange={(layout) => {
                if (!assistantId) return;
                void fetch(`/api/workspace/layouts/${encodeURIComponent(assistantId)}`, {
                  method: 'PUT',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify(layout),
                });
              }}
              onNodeSelect={onNodeSelect}
            />
          </Suspense>
        ) : (
          <CanvasMessage message={message} />
        )}
      </section>
      <aside aria-label={t('inspector.title')} className="min-h-52 bg-card">
        <div className="border-b px-4 py-3">
          <h2 className="text-sm font-semibold">{t('inspector.title')}</h2>
        </div>
        <RunInspector event={selectedEvent} />
        {connectionId && threadId ? (
          <CheckpointPanel
            {...(assistantId === undefined ? {} : { assistantId })}
            {...(capabilities === undefined ? {} : { capabilities })}
            connectionId={connectionId}
            {...(onRunEvent === undefined ? {} : { onEvent: onRunEvent })}
            {...(onThreadChange === undefined ? {} : { onThreadChange })}
            threadId={threadId}
          />
        ) : null}
      </aside>
    </div>
  );
}

function CanvasMessage({ message }: { readonly message: string }) {
  return (
    <div className="grid h-full min-h-[32rem] place-items-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}
