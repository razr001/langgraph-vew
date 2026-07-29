import { Button } from '@langgraph-view/ui';
import {
  createDebuggerState,
  reduceDebuggerState,
  type DebuggerEvent,
  type DebuggerState,
} from '@langgraph-view/debugger-core';
import type { CapabilitySet, ThreadState } from '@langgraph-view/langgraph-client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Languages, Moon, Sun, Waypoints } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConnectionAddressBar } from '../features/connections/connection-address-bar.js';
import { deriveThreadNodeStates } from '../features/graphs/graph-node-state.js';
import { GraphWorkspace } from '../features/workspace/graph-workspace.js';
import { RunComposer } from '../features/runs/run-composer.js';
import { InterruptController } from '../features/interrupts/interrupt-controller.js';
import { createInterruptSnapshot } from '../features/interrupts/interrupt-model.js';
import {
  clearActiveSession,
  readActiveSession,
  saveActiveSession,
} from '../features/interrupts/active-session.js';
import { buildHistoricalThreadEvents } from '../features/threads/historical-thread-events.js';
import {
  buildHistoricalCheckpointEvents,
  type HistoricalCheckpoint,
} from '../features/threads/historical-checkpoint-events.js';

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

function readInitialTheme(): Theme {
  return localStorage.getItem('langgraph-view.theme') === 'dark' ? 'dark' : 'light';
}

export function AppShell() {
  const { i18n, t } = useTranslation();
  const queryClient = useQueryClient();
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const [connectionId, setConnectionId] = useState<string>();
  const [capabilities, setCapabilities] = useState<CapabilitySet>();
  const [assistantId, setAssistantId] = useState<string>();
  const [debuggerState, setDebuggerState] = useState<DebuggerState>(createDebuggerState);
  const [runEvents, setRunEvents] = useState<readonly DebuggerEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>();
  const [activeThreadId, setActiveThreadId] = useState<string>();
  const [connectionBaseUrl, setConnectionBaseUrl] = useState<string>();
  const [restoredAssistantId, setRestoredAssistantId] = useState<string>();
  const activeCheckpointId = debuggerState.checkpoints.at(-1)?.checkpointId;
  const activeNodeId = Object.values(debuggerState.nodes).find(
    (node) => node.status === 'running' || node.status === 'interrupted',
  )?.nodeId;
  const liveThreadId = [...runEvents]
    .reverse()
    .find((event) => event.type === 'run.started')?.threadId;
  const isHistoricalThread = activeThreadId !== undefined && activeThreadId !== liveThreadId;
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
      const state = query.state.data;
      return debuggerState.status === 'interrupted' &&
        (!state || createInterruptSnapshot(state) === undefined)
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
    enabled: connectionId !== undefined && isHistoricalThread,
  });
  const historicalEvents = useMemo(() => {
    if (!activeThreadId || !threadState.data) return [];
    const stateEvents = buildHistoricalThreadEvents(activeThreadId, threadState.data.values);
    const hasMessageSteps = stateEvents.some(
      (event) => 'nodeId' in event && (event.nodeId === 'agent' || event.nodeId === 'tools'),
    );
    return !hasMessageSteps && threadHistory.data?.length
      ? buildHistoricalCheckpointEvents(activeThreadId, threadHistory.data)
      : stateEvents;
  }, [activeThreadId, threadHistory.data, threadState.data]);
  const interruptSnapshot = useMemo(
    () => (threadState.data ? createInterruptSnapshot(threadState.data) : undefined),
    [threadState.data],
  );
  const graphNodeStates = useMemo(
    () =>
      debuggerState.status === 'idle'
        ? deriveThreadNodeStates(threadState.data)
        : debuggerState.nodes,
    [debuggerState.nodes, debuggerState.status, threadState.data],
  );
  const visibleRunEvents =
    activeThreadId === undefined
      ? []
      : activeThreadId === liveThreadId
        ? runEvents
        : historicalEvents;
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
      event.type === 'run.interrupted'
    ) {
      void queryClient.invalidateQueries({ queryKey: ['threads', connectionId] });
      void queryClient.invalidateQueries({ queryKey: ['thread-state', connectionId] });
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
    setSelectedEventId(undefined);
    if (threadId && connectionBaseUrl && assistantId) {
      saveActiveSession({ assistantId, baseUrl: connectionBaseUrl, threadId });
    } else {
      clearActiveSession();
    }
  }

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
                setTheme((current) => {
                  const next = current === 'dark' ? 'light' : 'dark';
                  void fetch('/api/workspace/preferences', {
                    method: 'PATCH',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ theme: next }),
                  }).catch(() => undefined);
                  return next;
                });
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
          capabilities={capabilities}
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
          onRunEvent={handleRunEvent}
          onThreadChange={handleThreadChange}
          onThreadSelect={handleThreadSelect}
          inputPanel={
            connectionId && assistantId && capabilities ? (
              <RunComposer
                activeNodeId={activeNodeId}
                assistantId={assistantId}
                capabilities={capabilities}
                checkpointId={activeCheckpointId}
                connectionId={connectionId}
                debuggerCursor={debuggerState.cursor}
                debuggerStatus={debuggerState.status}
                key={`${connectionId}:${assistantId}`}
                onEvent={handleRunEvent}
                onThreadChange={handleThreadChange}
                selectedThreadId={activeThreadId}
              />
            ) : null
          }
          interruptPanel={
            connectionId &&
            assistantId &&
            activeThreadId &&
            interruptSnapshot &&
            capabilities?.resume.supported ? (
              <InterruptController
                assistantId={assistantId}
                connectionId={connectionId}
                debuggerCursor={debuggerState.cursor}
                onEvent={handleRunEvent}
                snapshot={interruptSnapshot}
                threadId={activeThreadId}
              />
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
