'use client';

import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@langgraph-view/ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CheckpointPanel } from '../debugger/checkpoint-panel';
import { ThreadSelector } from '../threads/thread-selector';
import { InteractionTrace } from './interaction-trace';
import { TraceExplorer } from './trace-explorer';

export type RunPanelTab = 'interact' | 'trace' | 'state';

export function RunPanel({
  assistantGraphId,
  assistantName,
  connectionId,
  events,
  historicalState,
  onSelect,
  onThreadSelect,
  onViewChange,
  interruptPanel,
  selectedEventId,
  threadDetailStatus = 'ready',
  threadId,
}: {
  readonly assistantGraphId?: string | undefined;
  readonly assistantName: string;
  readonly connectionId?: string | undefined;
  readonly events: readonly DebuggerEvent[];
  readonly historicalState?: unknown;
  readonly onSelect: (eventId: string) => void;
  readonly onThreadSelect?: (threadId: string | undefined) => void;
  readonly onViewChange?: (tab: RunPanelTab) => void;
  readonly interruptPanel?: ReactNode | undefined;
  readonly selectedEventId?: string | undefined;
  readonly threadDetailStatus?: 'error' | 'loading' | 'ready' | undefined;
  readonly threadId?: string | undefined;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<RunPanelTab>('interact');
  const selectTab = (nextTab: RunPanelTab) => {
    setTab(nextTab);
    onViewChange?.(nextTab);
  };

  return (
    <Tabs
      aria-label={t('trace.panel')}
      className="flex min-h-52 min-w-0 flex-col overflow-hidden bg-card"
      onValueChange={(value) => {
        selectTab(value as RunPanelTab);
      }}
      value={tab}
    >
      <header className="flex min-h-14 items-center justify-between gap-3 border-b px-4">
        {connectionId && assistantGraphId && onThreadSelect ? (
          <ThreadSelector
            activeThreadId={threadId}
            assistantName={assistantName}
            connectionId={connectionId}
            graphId={assistantGraphId}
            onSelect={onThreadSelect}
          />
        ) : (
          <h2 className="min-w-0 truncate text-sm font-medium">
            {threadId ? t('trace.thread', { threadId }) : t('trace.thread.empty')}
          </h2>
        )}
        <TabsList aria-label={t('trace.views')} className="shrink-0">
          <TabsTrigger value="interact">{t('trace.interact')}</TabsTrigger>
          <TabsTrigger value="trace">{t('trace.details')}</TabsTrigger>
          <TabsTrigger value="state">{t('trace.state')}</TabsTrigger>
        </TabsList>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <TabsContent value="interact">
          {threadDetailStatus !== 'ready' ? (
            <ThreadDetailNotice status={threadDetailStatus} />
          ) : (
            <InteractionTrace
              events={events}
              historicalState={historicalState}
              onSelect={onSelect}
            />
          )}
        </TabsContent>
        <TabsContent value="trace">
          {threadDetailStatus !== 'ready' ? (
            <ThreadDetailNotice status={threadDetailStatus} />
          ) : (
            <TraceExplorer
              assistantName={assistantName}
              events={events}
              onSelect={onSelect}
              selectedEventId={selectedEventId}
            />
          )}
        </TabsContent>
        <TabsContent value="state">
          {connectionId && threadId ? (
            <CheckpointPanel connectionId={connectionId} threadId={threadId} />
          ) : null}
        </TabsContent>
      </div>
      {tab === 'interact' && threadDetailStatus === 'ready' && interruptPanel ? (
        <div className="shrink-0">{interruptPanel}</div>
      ) : null}
    </Tabs>
  );
}

function ThreadDetailNotice({ status }: { readonly status: 'error' | 'loading' }) {
  const { t } = useTranslation();
  return (
    <div
      className={`grid min-h-52 place-items-center p-6 text-center text-sm ${
        status === 'error' ? 'text-red-600' : 'text-muted-foreground'
      }`}
      role={status === 'error' ? 'alert' : 'status'}
    >
      {t(status === 'error' ? 'thread.detail.error' : 'thread.detail.loading')}
    </div>
  );
}
