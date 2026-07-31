'use client';

import {
  Bot,
  Check,
  ChevronDown,
  CirclePause,
  GitBranch,
  Link2,
  LoaderCircle,
  Wrench,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { TraceSpan, TraceTurn } from './trace-span-model';

const depthClasses = ['pl-3', 'pl-8', 'pl-12', 'pl-16', 'pl-20', 'pl-24'] as const;

function depthClass(depth: number): string {
  return depthClasses[Math.min(depth, depthClasses.length - 1)] ?? 'pl-24';
}

export function TraceTree({
  onSelect,
  selectedKey,
  turns,
}: {
  readonly onSelect: (key: string, eventId?: string) => void;
  readonly selectedKey: string;
  readonly turns: readonly TraceTurn[];
}) {
  const { t } = useTranslation();

  return (
    <div className="min-h-0 overflow-y-auto border-r">
      <div className="flex h-12 items-center border-b px-3">
        <h3 className="text-sm font-semibold">{t('trace.turns')}</h3>
      </div>
      <div className="py-2">
        {turns.map((turn) => {
          const flattened = flattenSpans(turn);
          const turnKey = `turn:${turn.runId}`;
          return (
            <section key={turnKey}>
              <button
                aria-pressed={selectedKey === turnKey}
                className="flex w-full items-center gap-2 px-3 py-3 text-left hover:bg-muted/55 aria-pressed:bg-sky-100/80"
                onClick={() => {
                  onSelect(turnKey);
                }}
                type="button"
              >
                <span className="grid size-6 place-items-center rounded bg-blue-600 text-xs font-semibold text-white">
                  {turn.number}
                </span>
                <GitBranch aria-hidden="true" className="size-4 text-blue-600" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{turn.name}</span>
                <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" />
                <span className="sr-only">
                  {t('trace.turnLabel', { name: turn.name, number: turn.number })}
                </span>
              </button>
              {flattened.map(({ depth, span }) => (
                <SpanRow
                  depth={depth}
                  key={span.id}
                  onSelect={onSelect}
                  selected={selectedKey === `span:${span.id}`}
                  span={span}
                />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function SpanRow({
  depth,
  onSelect,
  selected,
  span,
}: {
  readonly depth: number;
  readonly onSelect: (key: string, eventId?: string) => void;
  readonly selected: boolean;
  readonly span: TraceSpan;
}) {
  return (
    <button
      aria-pressed={selected}
      className={`flex w-full items-center gap-2 py-2.5 pr-3 text-left hover:bg-muted/55 aria-pressed:bg-sky-100/80 ${depthClass(depth)}`}
      onClick={() => {
        onSelect(`span:${span.id}`, span.eventId);
      }}
      type="button"
    >
      <span className="h-full w-px self-stretch bg-border" />
      <SpanIcon kind={span.kind} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{span.name}</span>
      {span.status === 'running' ? (
        <LoaderCircle
          aria-label="running"
          className="size-3.5 animate-spin text-muted-foreground"
        />
      ) : span.status === 'interrupted' ? (
        <CirclePause aria-label="interrupted" className="size-3.5 text-amber-600" />
      ) : (
        <Check aria-label="completed" className="size-3.5 text-emerald-600" />
      )}
    </button>
  );
}

function SpanIcon({ kind }: { readonly kind: TraceSpan['kind'] }) {
  const className = 'size-3.5';
  if (kind === 'model') {
    return (
      <span className="grid size-6 place-items-center rounded bg-amber-500 text-white">
        <Bot aria-hidden="true" className={className} />
      </span>
    );
  }
  if (kind === 'tool') {
    return (
      <span className="grid size-6 place-items-center rounded bg-emerald-500 text-white">
        <Wrench aria-hidden="true" className={className} />
      </span>
    );
  }
  return (
    <span className="grid size-6 place-items-center rounded bg-blue-600 text-white">
      <Link2 aria-hidden="true" className={className} />
    </span>
  );
}

function flattenSpans(turn: TraceTurn): readonly {
  readonly depth: number;
  readonly span: TraceSpan;
}[] {
  const byParent = new Map<string, TraceSpan[]>();
  const ids = new Set(turn.spans.map((span) => span.id));
  for (const span of turn.spans) {
    const parent = span.parentId && ids.has(span.parentId) ? span.parentId : turn.runId;
    const siblings = byParent.get(parent) ?? [];
    siblings.push(span);
    byParent.set(parent, siblings);
  }

  const flattened: { depth: number; span: TraceSpan }[] = [];
  function append(parentId: string, depth: number): void {
    for (const span of byParent.get(parentId) ?? []) {
      flattened.push({ depth, span });
      append(span.id, depth + 1);
    }
  }
  append(turn.runId, 1);
  return flattened;
}
