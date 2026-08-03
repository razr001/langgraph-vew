'use client';

import { Button } from '@/components/ui';
import {
  createDebuggerState,
  reduceDebuggerState,
  type DebuggerEvent,
  type DebuggerState,
} from '@/lib/debugger';
import type { CapabilitySet, ThreadState } from '@/lib/langgraph-client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Languages, Moon, Sun, Waypoints } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConnectionAddressBar } from '../features/connections/connection-address-bar';
import { toInterruptLists, type BreakpointKind } from '../features/graphs/breakpoint-model';
import { deriveThreadNodeStates } from '../features/graphs/graph-node-state';
import { GraphWorkspace } from '../features/workspace/graph-workspace';
import { CheckpointResumeController } from '../features/runs/checkpoint-resume-controller';
import { RunComposer } from '../features/runs/run-composer';
import {
  isLiveRunSparse,
  selectHistoricalRunEvents,
  selectVisibleRunEvents,
  shouldLoadThreadHistory,
  shouldPollThreadHistory,
} from '../features/runs/live-run-trace';
import {
  clearActiveSession,
  readActiveSession,
  saveActiveSession,
} from '../features/interrupts/active-session';
import { createInterruptSnapshot } from '../features/interrupts/interrupt-model';
import { InterruptController } from '../features/interrupts/interrupt-controller';
import { buildHistoricalThreadEvents } from '../features/threads/historical-thread-events';
import {
  buildHistoricalCheckpointEvents,
  type HistoricalCheckpoint,
} from '../features/threads/historical-checkpoint-events';

type Theme = 'dark' | 'light';
const INTERRUPT_STATE_REFRESH_INTERVAL_MS = 500;

const connectionScopedQueries = new Set([
  'checkpoints',
  'graph-schema',
  'graph-topology',
  'graphs',
  'thread-state',
  'threads',
]);

export function AppShell() {
  const { i18n, t } = useTranslation();
  const queryClient = useQueryClient();
  const [theme, setTheme] = useState<Theme>('light');
  const [connectionId, setConnectionId] = useState<string>();
  const [capabilities, setCapabilities] = useState<CapabilitySet>();
  const [assistantId, setAssistantId] = useState<string>();
  const [debuggerState, setDebuggerState] = useState<DebuggerState>(createDebuggerState);
  const streamAborters = useRef(new Set<() => void>());
  const registerStreamAborter = useCallback((abort: () => void) => {
    streamAborters.current.add(abort);
    return () => {
      streamAborters.current.delete(abort);
    };
  }, []);
  const [runEvents, setRunEvents] = useState<readonly DebuggerEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>();
  const [activeThreadId, setActiveThreadId] = useState<string>();
  const [connectionBaseUrl, setConnectionBaseUrl] = useState<string>();
  const [restoredAssistantId, setRestoredAssistantId] = useState<string>();
  const [checkpointResumeActive, setCheckpointResumeActive] = useState(false);
  const liveThreadId = [...runEvents]
    .reverse()
    .find((event) => event.type === 'run.started')?.threadId;
  const isHistoricalThread = activeThreadId !== undefined && activeThreadId !== liveThreadId;
  const workspace = useQuery({
    queryKey: ['workspace'],
    queryFn: async () => {
      const response = await fetch('/api/workspace');
      if (!response.ok) throw new Error('WORKSPACE_FAILED');
      return (
        (await response.json()) as {
          data: { graphBreakpoints?: Record<string, Record<string, BreakpointKind>> };
        }
      ).data;
    },
  });
  const breakpointLists = toInterruptLists(
    assistantId ? (workspace.data?.graphBreakpoints?.[assistantId] ?? {}) : {},
  );
  const hasBreakpoints =
    breakpointLists.interruptBefore.length > 0 || breakpointLists.interruptAfter.length > 0;
  const liveRunSparse = isLiveRunSparse({
    runEvents,
    status: debuggerState.status,
    hasBreakpoints,
  });
  const threadState = useQuery({
    queryKey: ['thread-state', connectionId, activeThreadId],
    queryFn: async () => {
      const response = await fetch(
        `/api/connections/${connectionId ?? ''}/threads/${activeThreadId ?? ''}/state`,
      );
      if (!response.ok) throw new Error('THREAD_STATE_FAILED');
      return ((await response.json()) as { data: ThreadState }).data;
    },
    enabled: connectionId !== undefined && activeThreadId !== undefined,
    refetchInterval: (query) => {
      if (debuggerState.status === 'running') {
        return liveRunSparse ? INTERRUPT_STATE_REFRESH_INTERVAL_MS : false;
      }
      if (debuggerState.status !== 'interrupted') return false;
      const state = query.state.data;
      if (debuggerState.pendingInterrupts.length === 0) {
        return state ? false : INTERRUPT_STATE_REFRESH_INTERVAL_MS;
      }
      return !state || createInterruptSnapshot(state) === undefined
        ? INTERRUPT_STATE_REFRESH_INTERVAL_MS
        : false;
    },
  });
  const threadHistory = useQuery({
    queryKey: ['checkpoints', connectionId, activeThreadId],
    queryFn: async () => {
      const response = await fetch(
        `/api/connections/${connectionId ?? ''}/threads/${activeThreadId ?? ''}/checkpoints`,
      );
      if (!response.ok) throw new Error('CHECKPOINTS_FAILED');
      return ((await response.json()) as { data: readonly HistoricalCheckpoint[] }).data;
    },
    enabled: shouldLoadThreadHistory({
      connectionId,
      activeThreadId,
      isHistoricalThread,
      liveRunSparse,
    }),
    refetchInterval: shouldPollThreadHistory({
      liveRunSparse,
      status: debuggerState.status,
    })
      ? INTERRUPT_STATE_REFRESH_INTERVAL_MS
      : false,
  });
  const historicalEvents = useMemo(() => {
    if (!activeThreadId || !threadState.data) return [];
    const stateEvents = buildHistoricalThreadEvents(activeThreadId, threadState.data.values);
    const checkpointEvents = threadHistory.data?.length
      ? buildHistoricalCheckpointEvents(activeThreadId, threadHistory.data)
      : [];
    return selectHistoricalRunEvents({ stateEvents, checkpointEvents });
  }, [activeThreadId, threadHistory.data, threadState.data]);
  const interruptSnapshot = useMemo(
    () => (threadState.data ? createInterruptSnapshot(threadState.data) : undefined),
    [threadState.data],
  );
  const checkpointPausedCheckpointId =
    debuggerState.status === 'interrupted' && debuggerState.pendingInterrupts.length === 0
      ? threadState.data?.checkpoint.checkpointId
      : undefined;
  const pausedNextNodeIds = threadState.data?.nextNodeIds ?? [];
  const graphNodeStates = useMemo(() => {
    if (
      debuggerState.status === 'idle' ||
      (debuggerState.status === 'interrupted' && debuggerState.pendingInterrupts.length === 0) ||
      (debuggerState.status === 'running' && liveRunSparse)
    ) {
      return deriveThreadNodeStates(threadState.data, debuggerState.status === 'interrupted');
    }
    return debuggerState.nodes;
  }, [
    debuggerState.nodes,
    debuggerState.pendingInterrupts.length,
    debuggerState.status,
    liveRunSparse,
    threadState.data,
  ]);
  const visibleRunEvents = selectVisibleRunEvents({
    activeThreadId,
    liveThreadId,
    runEvents,
    historicalEvents,
    liveRunSparse,
  });
  const threadDetailStatus = isHistoricalThread
    ? threadState.isPending || threadHistory.isPending
      ? 'loading'
      : threadState.isError
        ? 'error'
        : 'ready'
    : 'ready';

  function handleRunEvent(event: DebuggerEvent) {
    setRunEvents((events) =>
      event.type === 'run.started' && event.sequence === 1 ? [event] : [...events, event],
    );
    setSelectedEventId(event.eventId);
    setDebuggerState((state) => {
      const source =
        event.type === 'run.started' && event.sequence === 1 ? createDebuggerState() : state;
      return reduceDebuggerState(source, event);
    });
    if (
      event.type === 'run.completed' ||
      event.type === 'run.failed' ||
      event.type === 'run.interrupted' ||
      event.type === 'run.cancelled'
    ) {
      void queryClient.invalidateQueries({ queryKey: ['threads', connectionId] });
      void queryClient.invalidateQueries({ queryKey: ['thread-state', connectionId] });
      void queryClient.invalidateQueries({ queryKey: ['checkpoints', connectionId] });
    }
  }

  function handleStop() {
    streamAborters.current.forEach((abort) => {
      abort();
    });
    setDebuggerState(createDebuggerState());
    setRunEvents([]);
    setSelectedEventId(undefined);
    setActiveThreadId(undefined);
    setCheckpointResumeActive(false);
    if (connectionId) {
      void queryClient.invalidateQueries({ queryKey: ['threads', connectionId] });
    }
  }

  function resetConnectionWorkspace() {
    setConnectionId(undefined);
    setConnectionBaseUrl(undefined);
    setCapabilities(undefined);
    setAssistantId(undefined);
    setDebuggerState(createDebuggerState());
    setRunEvents([]);
    setSelectedEventId(undefined);
    setActiveThreadId(undefined);
    setCheckpointResumeActive(false);
    queryClient.removeQueries({
      predicate: (query) => connectionScopedQueries.has(String(query.queryKey[0])),
    });
  }

  function handleAssistantChange(nextAssistantId: string | undefined) {
    setAssistantId(nextAssistantId);
    if (!nextAssistantId || !activeThreadId) return;
    if (restoredAssistantId && nextAssistantId === restoredAssistantId) {
      setRestoredAssistantId(undefined);
      return;
    }
    if (nextAssistantId !== assistantId) {
      setActiveThreadId(undefined);
      clearActiveSession();
    }
  }

  function handleThreadChange(threadId: string) {
    setActiveThreadId(threadId);
    if (connectionBaseUrl && assistantId) {
      saveActiveSession({ assistantId, baseUrl: connectionBaseUrl, threadId });
    }
  }

  function handleThreadSelect(threadId: string | undefined) {
    setActiveThreadId(threadId);
    setDebuggerState(createDebuggerState());
    setCheckpointResumeActive(false);
    setSelectedEventId(undefined);
    if (threadId && connectionBaseUrl && assistantId) {
      saveActiveSession({ assistantId, baseUrl: connectionBaseUrl, threadId });
    } else {
      clearActiveSession();
    }
  }

  useEffect(() => {
    const saved = localStorage.getItem('langgraph-view.theme');
    if (saved === 'dark' || saved === 'light') setTheme(saved);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('langgraph-view.theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = i18n.resolvedLanguage === 'zh-CN' ? 'zh-CN' : 'en';
  }, [i18n.resolvedLanguage]);

  async function toggleLocale() {
    const locale = i18n.resolvedLanguage === 'zh-CN' ? 'en' : 'zh-CN';
    await i18n.changeLanguage(locale);
    localStorage.setItem('langgraph-view.locale', locale);
    await fetch('/api/workspace/preferences', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locale }),
    }).catch(() => undefined);
  }

  function applyTheme(next: Theme) {
    setTheme(next);
    void fetch('/api/workspace/preferences', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ theme: next }),
    }).catch(() => undefined);
  }

  return (
    <div className="min-h-dvh bg-background text-card-foreground lg:h-dvh lg:overflow-hidden">
      <main className="grid min-h-dvh min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr] lg:h-dvh lg:min-h-0 lg:overflow-hidden">
        <header className="flex h-14 items-center gap-3 border-b bg-card px-3 sm:px-4">
          <Waypoints aria-hidden="true" className="size-5 text-primary md:hidden" />
          <h1 className="sr-only">{t('app.name')}</h1>
          <ConnectionAddressBar
            onConnected={(connection) => {
              setConnectionId(connection.id);
              setCapabilities(connection.capabilities);
              setConnectionBaseUrl(connection.baseUrl);
              const saved = readActiveSession();
              if (saved?.baseUrl === connection.baseUrl) {
                setActiveThreadId(saved.threadId);
                setRestoredAssistantId(saved.assistantId);
              } else {
                setActiveThreadId(undefined);
                setRestoredAssistantId(undefined);
                clearActiveSession();
              }
            }}
            onConnecting={resetConnectionWorkspace}
          />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Button
              aria-label={t('locale.change')}
              onClick={() => {
                void toggleLocale();
              }}
              size="icon"
              variant="ghost"
            >
              <Languages aria-hidden="true" className="size-4" />
            </Button>
            <Button
              aria-label={t('theme.change')}
              onClick={() => {
                applyTheme(theme === 'dark' ? 'light' : 'dark');
              }}
              size="icon"
              variant="ghost"
            >
              {theme === 'dark' ? (
                <Sun aria-hidden="true" className="size-4" />
              ) : (
                <Moon aria-hidden="true" className="size-4" />
              )}
            </Button>
          </div>
        </header>

        <GraphWorkspace
          canBreakpoint={capabilities?.interrupt.supported ?? false}
          connectionId={connectionId}
          historicalState={
            activeThreadId && activeThreadId !== liveThreadId ? threadState.data?.values : undefined
          }
          nodeStates={graphNodeStates}
          onAssistantChange={handleAssistantChange}
          onEventSelect={setSelectedEventId}
          onNodeSelect={(nodeId) => {
            const event = [...runEvents]
              .reverse()
              .find((candidate) => 'nodeId' in candidate && candidate.nodeId === nodeId);
            setSelectedEventId(event?.eventId);
          }}
          onThreadSelect={handleThreadSelect}
          inputPanel={
            connectionId && assistantId && capabilities ? (
              <RunComposer
                assistantId={assistantId}
                connectionId={connectionId}
                key={`${connectionId}:${assistantId}`}
                onEvent={handleRunEvent}
                onStop={handleStop}
                registerStreamAborter={registerStreamAborter}
                onThreadChange={handleThreadChange}
                runStatus={debuggerState.status}
                selectedThreadId={activeThreadId}
              />
            ) : null
          }
          interruptPanel={
            connectionId && assistantId && activeThreadId && capabilities?.resume.supported ? (
              interruptSnapshot ? (
                <InterruptController
                  assistantId={assistantId}
                  connectionId={connectionId}
                  debuggerCursor={debuggerState.cursor}
                  onEvent={handleRunEvent}
                  snapshot={interruptSnapshot}
                  registerStreamAborter={registerStreamAborter}
                  threadId={activeThreadId}
                />
              ) : checkpointPausedCheckpointId || checkpointResumeActive ? (
                <CheckpointResumeController
                  assistantId={assistantId}
                  connectionId={connectionId}
                  checkpointId={checkpointPausedCheckpointId}
                  debuggerCursor={debuggerState.cursor}
                  nextNodeIds={pausedNextNodeIds}
                  onEvent={handleRunEvent}
                  onResumeStateChange={setCheckpointResumeActive}
                  threadId={activeThreadId}
                />
              ) : null
            ) : null
          }
          runEvents={visibleRunEvents}
          selectedEventId={selectedEventId}
          threadId={activeThreadId}
          threadDetailStatus={threadDetailStatus}
        />
      </main>
    </div>
  );
}
