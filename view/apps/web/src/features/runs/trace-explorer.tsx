import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { Braces, MessageSquareText } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { TraceDataView } from './trace-data-view.js';
import { buildTraceTurns, type TraceSpan, type TraceTurn } from './trace-span-model.js';
import { TraceTree } from './trace-tree.js';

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
      <TraceDetails selection={selection} />
    </div>
  );
}

interface TraceSelection {
  readonly key: string;
  readonly name: string;
  readonly id: string;
  readonly input?: unknown;
  readonly output?: unknown;
  readonly attributes?: TraceTurn['attributes'];
  readonly kind: 'graph' | TraceSpan['kind'];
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

function TraceDetails({ selection }: { readonly selection: TraceSelection }) {
  const { t } = useTranslation();
  return (
    <div className="min-w-0 overflow-y-auto">
      <header className="flex min-h-14 items-center gap-3 border-b px-5">
        <TraceKindIcon kind={selection.kind} />
        <h3 className="min-w-0 truncate text-base font-semibold">{selection.name}</h3>
        <span className="truncate rounded bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
          ID {selection.id}
        </span>
      </header>
      <nav className="flex gap-1 border-b px-5 py-2 text-sm text-muted-foreground">
        <span className="rounded bg-muted px-3 py-1.5">{t('trace.feedback')}</span>
        <span className="px-3 py-1.5">{t('trace.input')}</span>
        <span className="px-3 py-1.5">{t('trace.output')}</span>
        <span className="px-3 py-1.5">{t('trace.attributes')}</span>
      </nav>
      <div className="space-y-5 p-5">
        <DetailSection
          icon={<MessageSquareText aria-hidden="true" className="size-4" />}
          title={t('trace.input')}
        >
          <TraceDataView value={selection.input} />
        </DetailSection>
        <DetailSection
          icon={<MessageSquareText aria-hidden="true" className="size-4" />}
          title={t('trace.output')}
        >
          <TraceDataView value={selection.output} />
        </DetailSection>
        <DetailSection
          icon={<Braces aria-hidden="true" className="size-4" />}
          title={t('trace.attributes')}
        >
          <TraceDataView value={selection.attributes} />
        </DetailSection>
      </div>
    </div>
  );
}

function DetailSection({
  children,
  icon,
  title,
}: {
  readonly children: ReactNode;
  readonly icon: ReactNode;
  readonly title: string;
}) {
  return (
    <section>
      <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        {icon}
        {title}
      </h4>
      {children}
    </section>
  );
}

function TraceKindIcon({ kind }: { readonly kind: TraceSelection['kind'] }) {
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded bg-blue-600 text-xs font-semibold text-white">
      {kind === 'model' ? 'M' : kind === 'tool' ? 'T' : 'G'}
    </span>
  );
}
