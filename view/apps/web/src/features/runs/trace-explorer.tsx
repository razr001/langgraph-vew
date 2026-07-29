import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { Braces, MessageSquareText } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
  const [activeSection, setActiveSection] = useState<TraceDetailSection>('feedback');
  const sectionRefs = useRef<Record<TraceDetailSection, HTMLElement | null>>({
    feedback: null,
    input: null,
    output: null,
    attributes: null,
  });

  useEffect(() => {
    setActiveSection('feedback');
  }, [selection.key]);

  const navigateTo = (section: TraceDetailSection) => {
    setActiveSection(section);
    sectionRefs.current[section]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-w-0 overflow-y-auto">
      <header className="flex min-h-14 items-center gap-3 border-b px-5">
        <TraceKindIcon kind={selection.kind} />
        <h3 className="min-w-0 truncate text-base font-semibold">{selection.name}</h3>
        <span className="truncate rounded bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
          ID {selection.id}
        </span>
      </header>
      <nav
        aria-label={t('trace.detailNavigation')}
        className="sticky top-0 z-10 flex gap-1 border-b bg-card px-5 py-2 text-sm text-muted-foreground"
      >
        {(
          [
            ['feedback', t('trace.feedback')],
            ['input', t('trace.input')],
            ['output', t('trace.output')],
            ['attributes', t('trace.attributes')],
          ] as const
        ).map(([section, label]) => (
          <button
            aria-current={activeSection === section ? 'true' : undefined}
            className="rounded px-3 py-1.5 hover:bg-muted/65 hover:text-foreground aria-current:bg-muted aria-current:text-foreground"
            key={section}
            onClick={() => {
              navigateTo(section);
            }}
            type="button"
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="space-y-5 p-5">
        <DetailSection
          elementRef={(element) => {
            sectionRefs.current.feedback = element;
          }}
          icon={<MessageSquareText aria-hidden="true" className="size-4" />}
          title={t('trace.feedback')}
        >
          <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            {t('trace.feedbackUnavailable')}
          </p>
        </DetailSection>
        <DetailSection
          elementRef={(element) => {
            sectionRefs.current.input = element;
          }}
          icon={<MessageSquareText aria-hidden="true" className="size-4" />}
          title={t('trace.input')}
        >
          <TraceDataView value={selection.input} />
        </DetailSection>
        <DetailSection
          elementRef={(element) => {
            sectionRefs.current.output = element;
          }}
          icon={<MessageSquareText aria-hidden="true" className="size-4" />}
          title={t('trace.output')}
        >
          <TraceDataView value={selection.output} />
        </DetailSection>
        <DetailSection
          elementRef={(element) => {
            sectionRefs.current.attributes = element;
          }}
          icon={<Braces aria-hidden="true" className="size-4" />}
          title={t('trace.attributes')}
        >
          <TraceDataView value={selection.attributes} />
        </DetailSection>
      </div>
    </div>
  );
}

type TraceDetailSection = 'feedback' | 'input' | 'output' | 'attributes';

function DetailSection({
  children,
  elementRef,
  icon,
  title,
}: {
  readonly children: ReactNode;
  readonly elementRef: (element: HTMLElement | null) => void;
  readonly icon: ReactNode;
  readonly title: string;
}) {
  return (
    <section className="scroll-mt-14" ref={elementRef}>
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
