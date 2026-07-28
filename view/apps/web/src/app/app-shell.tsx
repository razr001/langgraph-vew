import { Button } from '@langgraph-view/ui';
import {
  createDebuggerState,
  reduceDebuggerState,
  type DebuggerEvent,
  type DebuggerState,
} from '@langgraph-view/debugger-core';
import type { CapabilitySet } from '@langgraph-view/langgraph-client';
import { Check, Languages, Moon, Play, Plus, Sun, Waypoints } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { GraphWorkspace } from '../features/workspace/graph-workspace.js';
import { WorkspaceSidebar } from '../features/workspace/workspace-sidebar.js';
import { ConnectionDialog } from '../features/connections/connection-dialog.js';
import { RunComposer } from '../features/runs/run-composer.js';
import { RunTimeline } from '../features/runs/run-timeline.js';

type Theme = 'dark' | 'light';

function readInitialTheme(): Theme {
  return localStorage.getItem('langgraph-view.theme') === 'dark' ? 'dark' : 'light';
}

export function AppShell() {
  const { i18n, t } = useTranslation();
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const [isConnectionDialogOpen, setIsConnectionDialogOpen] = useState(false);
  const [connectionId, setConnectionId] = useState<string>();
  const [capabilities, setCapabilities] = useState<CapabilitySet>();
  const [assistantId, setAssistantId] = useState<string>();
  const [debuggerState, setDebuggerState] = useState<DebuggerState>(createDebuggerState);
  const [isRunComposerOpen, setIsRunComposerOpen] = useState(false);
  const [runEvents, setRunEvents] = useState<readonly DebuggerEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>();
  const [activeThreadId, setActiveThreadId] = useState<string>();
  const selectedEvent = runEvents.find((event) => event.eventId === selectedEventId);
  const activeCheckpointId = debuggerState.checkpoints.at(-1)?.checkpointId;
  const activeNodeId = Object.values(debuggerState.nodes).find(
    (node) => node.status === 'running' || node.status === 'interrupted',
  )?.nodeId;

  function handleRunEvent(event: DebuggerEvent) {
    setRunEvents((events) => (event.type === 'run.started' ? [event] : [...events, event]));
    setSelectedEventId(event.eventId);
    setDebuggerState((state) =>
      reduceDebuggerState(event.type === 'run.started' ? createDebuggerState() : state, event),
    );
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
    <div className="grid min-h-screen grid-cols-1 bg-background text-card-foreground md:grid-cols-[15rem_1fr]">
      <WorkspaceSidebar
        onAddConnection={() => {
          setIsConnectionDialogOpen(true);
        }}
      />

      <main className="grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto]">
        <header className="flex h-14 items-center gap-3 border-b bg-card px-3 sm:px-4">
          <Waypoints aria-hidden="true" className="size-5 text-primary md:hidden" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate font-mono text-sm font-semibold">customer-support</h1>
              <span className="hidden items-center gap-1 rounded-full border bg-muted px-2 py-0.5 text-[0.6875rem] text-muted-foreground sm:inline-flex">
                <Check aria-hidden="true" className="size-3 text-emerald-600" />
                {t('connection.connected')}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">local / agent</p>
          </div>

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
            aria-label={t('connection.add')}
            className="md:hidden"
            onClick={() => {
              setIsConnectionDialogOpen(true);
            }}
            size="icon"
            variant="ghost"
          >
            <Plus aria-hidden="true" className="size-4" />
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
          <Button
            aria-label={t('run.start')}
            disabled={!connectionId || !assistantId}
            onClick={() => {
              setIsRunComposerOpen(true);
            }}
            size="sm"
          >
            <Play aria-hidden="true" className="size-3.5 fill-current" />
            <span className="hidden sm:inline">{t('run.start')}</span>
          </Button>
        </header>

        <GraphWorkspace
          capabilities={capabilities}
          connectionId={connectionId}
          nodeStates={debuggerState.nodes}
          onAssistantChange={setAssistantId}
          onNodeSelect={(nodeId) => {
            const event = [...runEvents]
              .reverse()
              .find((candidate) => 'nodeId' in candidate && candidate.nodeId === nodeId);
            setSelectedEventId(event?.eventId);
          }}
          onRunEvent={handleRunEvent}
          onThreadChange={setActiveThreadId}
          selectedEvent={selectedEvent}
          threadId={activeThreadId}
        />

        <RunTimeline
          events={runEvents}
          onSelect={setSelectedEventId}
          selectedEventId={selectedEventId}
        />
      </main>
      {isConnectionDialogOpen ? (
        <ConnectionDialog
          onConnected={(connection) => {
            setConnectionId(connection.id);
            setCapabilities(connection.capabilities);
          }}
          onClose={() => {
            setIsConnectionDialogOpen(false);
          }}
        />
      ) : null}
      {isRunComposerOpen && connectionId && assistantId && capabilities ? (
        <RunComposer
          assistantId={assistantId}
          {...(activeNodeId ? { activeNodeId } : {})}
          capabilities={capabilities}
          {...(activeCheckpointId ? { checkpointId: activeCheckpointId } : {})}
          connectionId={connectionId}
          debuggerStatus={debuggerState.status}
          onClose={() => {
            setIsRunComposerOpen(false);
          }}
          onEvent={handleRunEvent}
          onThreadChange={setActiveThreadId}
        />
      ) : null}
    </div>
  );
}
