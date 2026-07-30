'use client';

import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { ChevronRight, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
  buildInteractionTurns,
  type InteractionStep,
  type TraceRole,
} from './interaction-trace-model';
import { PayloadViewer } from './payload-viewer';
import { TraceDataView } from './trace-data-view';

export { buildInteractionTurns } from './interaction-trace-model';

export function InteractionTrace({
  events,
  historicalState,
  onSelect,
}: {
  readonly events: readonly DebuggerEvent[];
  readonly historicalState?: unknown;
  readonly onSelect: (eventId: string) => void;
}) {
  const { t } = useTranslation();
  const turns = buildInteractionTurns(events);

  if (turns.length === 0) {
    if (historicalState !== undefined) {
      return (
        <div className="p-5">
          <PayloadViewer label={t('thread.history.state')} value={historicalState} />
        </div>
      );
    }
    return (
      <div className="grid min-h-52 place-items-center p-6 text-center text-sm text-muted-foreground">
        {t('trace.empty')}
      </div>
    );
  }

  return (
    <div className="space-y-8 px-5 py-6">
      {turns.map((turn) => (
        <section aria-labelledby={`turn-${String(turn.number)}`} key={turn.runId ?? turn.number}>
          <h3
            className="mb-6 text-center text-sm font-medium tracking-wide text-muted-foreground"
            id={`turn-${String(turn.number)}`}
          >
            {t('trace.turn', { number: turn.number })}
          </h3>
          <div className="space-y-5">
            {turn.steps.map((step) => (
              <TraceStep key={step.id} onSelect={onSelect} step={step} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function TraceStep({
  onSelect,
  step,
}: {
  readonly onSelect: (eventId: string) => void;
  readonly step: InteractionStep;
}) {
  const { t } = useTranslation();
  const isFinalAi = step.role === 'ai' && Boolean(step.content) && !step.toolCalls?.length;
  const isOpen = step.role === 'human' || isFinalAi;
  const label =
    step.role === 'human'
      ? t('trace.human')
      : step.role === 'tool'
        ? t('trace.tool')
        : t('trace.ai');

  return (
    <details className="group" open={isOpen}>
      <summary
        className="flex cursor-pointer list-none items-center gap-3 rounded-sm py-1 focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden"
        onClick={() => {
          onSelect(step.eventId);
        }}
      >
        <TraceIcon role={step.role} />
        <ChevronRight
          aria-hidden="true"
          className="size-4 text-muted-foreground transition-transform group-open:rotate-90"
        />
        <span className="font-medium">{step.nodeId}</span>
      </summary>
      <div className="ml-10 pt-2">
        <div className="rounded-md bg-muted/55 px-4 py-3">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground">{label}</p>
          {step.content ? (
            <p className="mt-2 text-sm leading-6 whitespace-pre-wrap">{step.content}</p>
          ) : step.value !== undefined ? (
            <div className="mt-2">
              <TraceDataView value={step.value} />
            </div>
          ) : step.toolCalls?.length ? (
            <div className="mt-2 space-y-2">
              <p className="text-sm text-muted-foreground">
                {t('trace.callingTools', {
                  tools: step.toolCalls.map((call) => call.name).join(', '),
                })}
              </p>
              {step.toolCalls.map((call, index) =>
                call.args !== undefined ? (
                  <div key={`${call.name}-${String(index)}`} className="space-y-1">
                    <p className="font-mono text-xs">{call.name}</p>
                    <TraceDataView value={call.args} />
                  </div>
                ) : null,
              )}
            </div>
          ) : null}
        </div>
      </div>
    </details>
  );
}

function TraceIcon({ role }: { readonly role: TraceRole }) {
  if (role === 'human') {
    return (
      <span className="grid size-7 place-items-center rounded-full border border-foreground/70">
        <UserRound aria-hidden="true" className="size-4" />
      </span>
    );
  }
  if (role === 'tool') {
    return (
      <span className="grid size-7 place-items-center rounded-full border border-amber-600/70 bg-amber-50 text-amber-700">
        <span aria-hidden="true" className="text-xs font-semibold">
          T
        </span>
      </span>
    );
  }
  return (
    <span className="grid size-7 place-items-center rounded-full border border-fuchsia-500/70 bg-fuchsia-50 text-fuchsia-700">
      <span aria-hidden="true" className="text-xs font-semibold">
        A
      </span>
    </span>
  );
}
