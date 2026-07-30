'use client';

import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { Activity } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function RunTimeline({
  events,
  onSelect,
  selectedEventId,
}: {
  readonly events: readonly DebuggerEvent[];
  readonly onSelect: (eventId: string) => void;
  readonly selectedEventId: string | undefined;
}) {
  const { t } = useTranslation();
  const visibleEvents = events.slice(-250);
  return (
    <section aria-labelledby="timeline-title" className="border-t bg-card">
      <div className="flex h-10 items-center gap-2 border-b px-4">
        <h2 className="text-xs font-semibold" id="timeline-title">
          {t('timeline.title')}
        </h2>
        <span className="text-xs text-muted-foreground">
          {events.length ? t('timeline.count', { count: events.length }) : t('timeline.empty')}
        </span>
      </div>
      {events.length ? (
        <div aria-label={t('timeline.events')} className="flex max-h-36 gap-1 overflow-auto p-2">
          {visibleEvents.map((event) => (
            <button
              aria-pressed={selectedEventId === event.eventId}
              className="timeline-event flex min-w-44 items-center gap-2 rounded-md border px-3 py-2 text-left text-xs hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary/8"
              key={event.eventId}
              onClick={() => {
                onSelect(event.eventId);
              }}
              type="button"
            >
              <Activity aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate font-mono">{event.type}</span>
                <span className="text-muted-foreground">#{event.sequence}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
