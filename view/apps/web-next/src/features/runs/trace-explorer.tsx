'use client';

import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { TraceDetails, type TraceSelection } from './trace-details';
import { buildTraceTurns, type TraceTurn } from './trace-span-model';
import { TraceTree } from './trace-tree';

export function TraceExplorer({
  assistantName,
  events,
  onSelect,
  selectedEventId,
}: {
  readonly assistantName: string;
  readonly events: readonly DebuggerEvent[];
  readonly onSelect: (eventId: string) => void;
  readonly selectedEventId?: string | undefined;
}) {
  const { t } = useTranslation();
  const turns = useMemo(() => buildTraceTurns(events, assistantName), [assistantName, events]);
  const fallbackKey = turns.length ? `turn:${turns.at(-1)?.runId ?? ''}` : '';
  const [selectedKey, setSelectedKey] = useState(fallbackKey);

  useEffect(() => {
    if (!selectedEventId) return;
    const span = turns
      .flatMap((turn) => turn.spans)
      .find((item) => item.eventId === selectedEventId);
    if (span) setSelectedKey(`span:${span.id}`);
  }, [selectedEventId, turns]);

  const selection = findSelection(turns, selectedKey) ?? findSelection(turns, fallbackKey);
  if (turns.length === 0 || !selection) {
    return (
      <div className="grid min-h-52 place-items-center p-6 text-sm text-muted-foreground">
        {t('trace.empty')}
      </div>
    );
  }

  return (
    <div className="grid min-h-[32rem] grid-cols-[minmax(16rem,42%)_minmax(0,1fr)]">
      <TraceTree
        onSelect={(key, eventId) => {
          setSelectedKey(key);
          if (eventId) onSelect(eventId);
        }}
        selectedKey={selection.key}
        turns={turns}
      />
      <TraceDetails key={selection.key} selection={selection} />
    </div>
  );
}

function findSelection(turns: readonly TraceTurn[], key: string): TraceSelection | undefined {
  for (const turn of turns) {
    if (key === `turn:${turn.runId}`) {
      return {
        key,
        name: turn.name,
        id: turn.runId,
        input: turn.input,
        output: turn.output,
        attributes: turn.attributes,
        kind: 'graph',
      };
    }
    const span = turn.spans.find((item) => key === `span:${item.id}`);
    if (span) {
      return {
        key,
        name: span.name,
        id: span.id,
        input: span.input,
        output: span.output,
        attributes: span.attributes,
        kind: span.kind,
      };
    }
  }
  return undefined;
}
