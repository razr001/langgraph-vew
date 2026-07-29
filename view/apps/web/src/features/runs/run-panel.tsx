import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import type { CapabilitySet } from '@langgraph-view/langgraph-client';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CheckpointPanel } from '../debugger/checkpoint-panel.js';
import { ThreadSelector } from '../threads/thread-selector.js';
import { InteractionTrace } from './interaction-trace.js';
import { TraceExplorer } from './trace-explorer.js';

export type RunPanelTab = 'interact' | 'trace' | 'state';

export function RunPanel({
  assistantId,
  assistantGraphId,
  assistantName,
  capabilities,
  connectionId,
  events,
  historicalState,
  onEvent,
  onSelect,
  onThreadChange,
  onThreadSelect,
  onViewChange,
  interruptPanel,
  selectedEventId,
  threadDetailStatus = 'ready',
  threadId,
}: {
  readonly assistantId?: string | undefined;
  readonly assistantGraphId?: string | undefined;
  readonly assistantName: string;
  readonly capabilities?: CapabilitySet | undefined;
  readonly connectionId?: string | undefined;
  readonly events: readonly DebuggerEvent[];
  readonly historicalState?: unknown;
  readonly onEvent?: (event: DebuggerEvent) => void;
  readonly onSelect: (eventId: string) => void;
  readonly onThreadChange?: (threadId: string) => void;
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
    <aside
      aria-label={t('trace.panel')}
      className="flex min-h-52 min-w-0 flex-col overflow-hidden bg-card"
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
        <div
          aria-label={t('trace.views')}
          className="flex shrink-0 rounded-md border bg-muted/45 p-0.5"
          role="tablist"
        >
          <TabButton
            active={tab === 'interact'}
            label={t('trace.interact')}
            onClick={() => {
              selectTab('interact');
            }}
          />
          <TabButton
            active={tab === 'trace'}
            label={t('trace.details')}
            onClick={() => {
              selectTab('trace');
            }}
          />
          <TabButton
            active={tab === 'state'}
            label={t('trace.state')}
            onClick={() => {
              selectTab('state');
            }}
          />
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {threadDetailStatus !== 'ready' && tab !== 'state' ? (
          <ThreadDetailNotice status={threadDetailStatus} />
        ) : tab === 'interact' ? (
          <div aria-label={t('trace.interact')} role="tabpanel">
            {interruptPanel}
            <InteractionTrace
              events={events}
              historicalState={historicalState}
              onSelect={onSelect}
            />
          </div>
        ) : tab === 'trace' ? (
          <div aria-label={t('trace.details')} role="tabpanel">
            <TraceExplorer
              assistantName={assistantName}
              events={events}
              onSelect={onSelect}
              selectedEventId={selectedEventId}
            />
          </div>
        ) : (
          <div aria-label={t('trace.state')} role="tabpanel">
            {connectionId && threadId ? (
              <CheckpointPanel
                {...(assistantId === undefined ? {} : { assistantId })}
                {...(capabilities === undefined ? {} : { capabilities })}
                connectionId={connectionId}
                {...(onEvent === undefined ? {} : { onEvent })}
                {...(onThreadChange === undefined ? {} : { onThreadChange })}
                threadId={threadId}
              />
            ) : null}
          </div>
        )}
      </div>
    </aside>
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

function TabButton({
  active,
  label,
  onClick,
}: {
  readonly active: boolean;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      aria-selected={active}
      className="rounded-sm px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-sm"
      onClick={onClick}
      role="tab"
      type="button"
    >
      {label}
    </button>
  );
}
