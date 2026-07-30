'use client';

import type { NodeExecutionState } from '@langgraph-view/debugger-core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@langgraph-view/ui';

import { clearBreakpoint, toggleBreakpoint, type BreakpointKind } from '../graphs/breakpoint-model';
import { highlightGraphNodes, layoutGraph, type GraphTopologyDto } from '../graphs/graph-layout';

const GraphCanvas = lazy(async () => {
  const module = await import('../graphs/graph-canvas');
  return { default: module.GraphCanvas };
});

interface AssistantDto {
  readonly assistantId: string;
  readonly graphId: string;
  readonly name: string;
}
interface WorkspaceDto {
  readonly graphLayouts: Readonly<
    Record<string, Readonly<Record<string, { readonly x: number; readonly y: number }>>>
  >;
  readonly graphBreakpoints?: Readonly<Record<string, Readonly<Record<string, BreakpointKind>>>>;
}

async function getJson<Value>(url: string): Promise<Value> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('REQUEST_FAILED');
  return ((await response.json()) as { data: Value }).data;
}

export function GraphWorkspace({
  canBreakpoint,
  connectionId,
  nodeStates = {},
  onAssistantChange,
  onNodeSelect,
}: {
  readonly canBreakpoint?: boolean | undefined;
  readonly connectionId?: string | undefined;
  readonly nodeStates?: Readonly<Record<string, NodeExecutionState>>;
  readonly onAssistantChange?: (assistantId: string | undefined) => void;
  readonly onNodeSelect?: (nodeId: string) => void;
}) {
  const { t } = useTranslation();
  const [assistantId, setAssistantId] = useState<string>();
  const [searchQuery, setSearchQuery] = useState('');
  const queryClient = useQueryClient();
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
  const breakpoints = assistantId ? workspace.data?.graphBreakpoints?.[assistantId] : undefined;
  const handleToggleBreakpoint = useCallback(
    async (nodeId: string, kind: BreakpointKind | 'clear') => {
      if (!assistantId) return;
      const data = queryClient.getQueryData<WorkspaceDto>(['workspace']);
      const current = data?.graphBreakpoints?.[assistantId] ?? {};
      const next =
        kind === 'clear'
          ? clearBreakpoint(current, nodeId)
          : toggleBreakpoint(current, nodeId, kind);
      await fetch(`/api/workspace/breakpoints/${encodeURIComponent(assistantId)}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(next),
      });
      await queryClient.invalidateQueries({ queryKey: ['workspace'] });
    },
    [assistantId, queryClient],
  );
  const graph = useMemo(() => {
    const layout = topology.data ? layoutGraph(topology.data) : { nodes: [], edges: [] };
    const savedLayout = assistantId ? workspace.data?.graphLayouts[assistantId] : undefined;
    const searched = highlightGraphNodes(layout.nodes, searchQuery);
    return {
      ...layout,
      nodes: searched.map((node) => {
        const position = savedLayout?.[node.id] ?? node.position;
        const status = nodeStates[node.id]?.status;
        const data = {
          ...node.data,
          breakpoint: breakpoints?.[node.id],
          canBreakpoint,
          onToggleBreakpoint: handleToggleBreakpoint,
        };
        return status
          ? {
              ...node,
              position,
              data,
              className: `${node.className ?? ''} graph-node-${status}`.trim(),
            }
          : { ...node, position, data };
      }),
    };
  }, [
    assistantId,
    breakpoints,
    canBreakpoint,
    handleToggleBreakpoint,
    nodeStates,
    searchQuery,
    topology.data,
    workspace.data?.graphLayouts,
  ]);
  const message =
    assistants.isError || topology.isError
      ? t('graph.error')
      : connectionId
        ? t('graph.loading')
        : t('graph.connect');

  return (
    <div
      className="grid min-h-0 grid-cols-1 grid-rows-1 lg:overflow-hidden"
      data-testid="graph-workspace"
    >
      <section
        aria-label={t('workspace.graphs')}
        className="relative min-h-[28rem] overflow-hidden bg-muted/35 lg:min-h-0"
      >
        {assistants.data?.length ? (
          <div className="absolute inset-x-3 top-3 z-10 flex gap-3">
            <div className="min-w-0 flex-1 sm:max-w-52">
              <Select
                onValueChange={(value) => {
                  setAssistantId(value);
                }}
                {...(assistantId === undefined ? {} : { value: assistantId })}
              >
                <SelectTrigger aria-label={t('graph.select')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {assistants.data.map((assistant) => (
                    <SelectItem key={assistant.assistantId} value={assistant.assistantId}>
                      {assistant.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="relative min-w-0 flex-1 sm:ml-auto sm:max-w-48">
              <span className="sr-only">{t('toolbar.search')}</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground"
              />
              <Input
                aria-label={t('toolbar.search')}
                className="bg-card pl-8"
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                }}
                placeholder={t('toolbar.search')}
                type="search"
                value={searchQuery}
              />
            </label>
          </div>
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
    </div>
  );
}

function CanvasMessage({ message }: { readonly message: string }) {
  return (
    <div className="grid h-full min-h-[32rem] place-items-center text-sm text-muted-foreground lg:min-h-0">
      {message}
    </div>
  );
}
