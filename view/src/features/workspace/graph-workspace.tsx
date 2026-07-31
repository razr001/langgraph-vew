'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DebuggerEvent, NodeExecutionState } from '@/lib/debugger';
import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import type { CSSProperties, ReactNode } from 'react';

import { clearBreakpoint, toggleBreakpoint, type BreakpointKind } from '../graphs/breakpoint-model';
import { highlightGraphNodes, layoutGraph, type GraphTopologyDto } from '../graphs/graph-layout';
import { RunPanel, type RunPanelTab } from '../runs/run-panel';
import { WorkspaceSplitHandle } from './workspace-split-handle';
import {
  DEFAULT_WORKSPACE_GRAPH_HEIGHT,
  DEFAULT_WORKSPACE_SPLITS,
  parseWorkspaceSplitPreferences,
  type WorkspaceSplitMode,
  type WorkspaceSplitPreferences,
} from './workspace-split';

const WORKSPACE_SPLIT_STORAGE_KEY = 'langgraph-view.workspace-split';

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
  onEventSelect,
  onNodeSelect,
  onThreadSelect,
  inputPanel,
  interruptPanel,
  historicalState,
  runEvents = [],
  selectedEventId,
  threadDetailStatus,
  threadId,
}: {
  readonly canBreakpoint?: boolean | undefined;
  readonly connectionId?: string | undefined;
  readonly nodeStates?: Readonly<Record<string, NodeExecutionState>>;
  readonly onAssistantChange?: (assistantId: string | undefined) => void;
  readonly onEventSelect?: (eventId: string) => void;
  readonly onNodeSelect?: (nodeId: string) => void;
  readonly onThreadSelect?: (threadId: string | undefined) => void;
  readonly inputPanel?: ReactNode | undefined;
  readonly interruptPanel?: ReactNode | undefined;
  readonly historicalState?: unknown;
  readonly runEvents?: readonly DebuggerEvent[];
  readonly selectedEventId?: string | undefined;
  readonly threadDetailStatus?: 'error' | 'loading' | 'ready' | undefined;
  readonly threadId?: string | undefined;
}) {
  const { t } = useTranslation();
  const [assistantId, setAssistantId] = useState<string>();
  const [runView, setRunView] = useState<RunPanelTab>('interact');
  const [splitPreferences, setSplitPreferences] = useState<WorkspaceSplitPreferences>({});
  const hydratedRef = useRef(false);
  const [searchQuery, setSearchQuery] = useState('');
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const graphSplitContainerRef = useRef<HTMLDivElement>(null);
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
  useEffect(() => {
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      setSplitPreferences(
        parseWorkspaceSplitPreferences(window.localStorage.getItem(WORKSPACE_SPLIT_STORAGE_KEY)),
      );
      return;
    }
    window.localStorage.setItem(WORKSPACE_SPLIT_STORAGE_KEY, JSON.stringify(splitPreferences));
  }, [splitPreferences]);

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
  const selectedAssistant = assistants.data?.find(
    (assistant) => assistant.assistantId === assistantId,
  );
  const assistantName = selectedAssistant?.name ?? assistantId ?? t('trace.graph');
  const splitMode: WorkspaceSplitMode = runView === 'trace' ? 'trace' : 'standard';
  const splitPercentage = splitPreferences[splitMode] ?? DEFAULT_WORKSPACE_SPLITS[splitMode];
  const updateSplit = (percentage: number) => {
    setSplitPreferences((current) => ({ ...current, [splitMode]: percentage }));
  };
  const graphHeightPercentage = splitPreferences.graphHeight ?? DEFAULT_WORKSPACE_GRAPH_HEIGHT;
  const updateGraphHeight = (percentage: number) => {
    setSplitPreferences((current) => ({ ...current, graphHeight: percentage }));
  };

  return (
    <div
      className="workspace-split-layout grid min-h-0 grid-cols-1 lg:overflow-hidden"
      ref={splitContainerRef}
      style={{ '--workspace-left-width': `${String(splitPercentage)}%` } as CSSProperties}
    >
      <div
        className="grid min-h-0 min-w-0 grid-rows-[minmax(28rem,1fr)_auto] lg:grid-rows-[minmax(12rem,var(--workspace-graph-height))_0.5rem_minmax(12rem,1fr)] lg:overflow-hidden"
        data-testid="graph-workspace-pane"
        ref={graphSplitContainerRef}
        style={{ '--workspace-graph-height': `${String(graphHeightPercentage)}%` } as CSSProperties}
      >
        <section
          aria-label={t('workspace.graphs')}
          className="relative min-h-[28rem] overflow-hidden bg-muted/35 lg:min-h-0"
        >
          {assistants.data?.length ? (
            <>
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
        <WorkspaceSplitHandle
          containerRef={graphSplitContainerRef}
          label={t('workspace.resizeGraphHeight')}
          onChange={updateGraphHeight}
          orientation="horizontal"
          percentage={graphHeightPercentage}
        />
        {inputPanel}
      </div>
      <WorkspaceSplitHandle
        containerRef={splitContainerRef}
        label={t('workspace.resizePanels')}
        onChange={updateSplit}
        percentage={splitPercentage}
      />
      <RunPanel
        {...(selectedAssistant?.graphId === undefined
          ? {}
          : { assistantGraphId: selectedAssistant.graphId })}
        assistantName={assistantName}
        {...(connectionId === undefined ? {} : { connectionId })}
        events={runEvents}
        historicalState={historicalState}
        onSelect={onEventSelect ?? (() => undefined)}
        {...(onThreadSelect === undefined ? {} : { onThreadSelect })}
        onViewChange={setRunView}
        interruptPanel={interruptPanel}
        selectedEventId={selectedEventId}
        threadDetailStatus={threadDetailStatus}
        threadId={threadId}
      />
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
