import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import type { CapabilitySet } from '@langgraph-view/langgraph-client';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CheckpointPanel } from '../debugger/checkpoint-panel.js';
import { InteractionTrace } from './interaction-trace.js';
import { RunInspector } from './run-inspector.js';
import { RunTimeline } from './run-timeline.js';

type RunPanelTab = 'interact' | 'trace';

export function RunPanel({
  assistantId,
  capabilities,
  connectionId,
  events,
  onEvent,
  onSelect,
  onThreadChange,
  reviewPanel,
  selectedEvent,
  selectedEventId,
  threadId,
}: {
  readonly assistantId?: string | undefined;
  readonly capabilities?: CapabilitySet | undefined;
  readonly connectionId?: string | undefined;
  readonly events: readonly DebuggerEvent[];
  readonly onEvent?: (event: DebuggerEvent) => void;
  readonly onSelect: (eventId: string) => void;
  readonly onThreadChange?: (threadId: string) => void;
  readonly reviewPanel?: ReactNode | undefined;
  readonly selectedEvent?: DebuggerEvent | undefined;
  readonly selectedEventId?: string | undefined;
  readonly threadId?: string | undefined;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<RunPanelTab>('interact');

  return (
    <aside
      aria-label={t('trace.panel')}
      className="flex min-h-52 min-w-0 flex-col overflow-hidden bg-card"
    >
      <header className="flex min-h-14 items-center justify-between gap-3 border-b px-4">
        <h2 className="min-w-0 truncate text-sm font-medium">
          {threadId ? t('trace.thread', { threadId }) : t('trace.thread.empty')}
        </h2>
        <div
          aria-label={t('trace.views')}
          className="flex shrink-0 rounded-md border bg-muted/45 p-0.5"
          role="tablist"
        >
          <TabButton
            active={tab === 'interact'}
            label={t('trace.interact')}
            onClick={() => {
              setTab('interact');
            }}
          />
          <TabButton
            active={tab === 'trace'}
            label={t('trace.details')}
            onClick={() => {
              setTab('trace');
            }}
          />
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'interact' ? (
          <div aria-label={t('trace.interact')} role="tabpanel">
            {reviewPanel}
            <InteractionTrace events={events} onSelect={onSelect} />
          </div>
        ) : (
          <div aria-label={t('trace.details')} role="tabpanel">
            <RunTimeline events={events} onSelect={onSelect} selectedEventId={selectedEventId} />
            <RunInspector event={selectedEvent} />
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
