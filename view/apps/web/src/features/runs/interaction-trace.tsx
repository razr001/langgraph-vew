import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { Bot, ChevronRight, UserRound, Wrench } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type TraceRole = 'human' | 'ai' | 'tool';

export interface InteractionStep {
  readonly id: string;
  readonly eventId: string;
  readonly nodeId: string;
  readonly role: TraceRole;
  readonly content?: string | undefined;
  readonly toolName?: string | undefined;
  readonly toolNames?: readonly string[] | undefined;
}

export interface InteractionTurn {
  readonly number: number;
  readonly runId?: string | undefined;
  readonly steps: readonly InteractionStep[];
}

interface NormalizedMessage {
  readonly role: TraceRole;
  readonly content?: string | undefined;
  readonly toolName?: string | undefined;
  readonly toolNames?: readonly string[] | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readContent(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined;
  if (!Array.isArray(value)) return undefined;
  const text = value
    .slice(0, 100)
    .flatMap((part) => {
      if (typeof part === 'string') return [part];
      if (!isRecord(part) || typeof part.text !== 'string') return [];
      return [part.text];
    })
    .join('\n')
    .trim();
  return text || undefined;
}

function readToolNames(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((call) =>
    isRecord(call) && typeof call.name === 'string' ? [call.name] : [],
  );
}

function normalizeMessage(value: Record<string, unknown>): NormalizedMessage | undefined {
  const rawRole = value.type ?? value.role;
  const role =
    rawRole === 'human' || rawRole === 'user'
      ? 'human'
      : rawRole === 'ai' || rawRole === 'assistant'
        ? 'ai'
        : rawRole === 'tool'
          ? 'tool'
          : undefined;
  if (!role) return undefined;

  return {
    role,
    content: readContent(value.content),
    ...(role === 'ai' ? { toolNames: readToolNames(value.tool_calls ?? value.toolCalls) } : {}),
    ...(role === 'tool' && typeof value.name === 'string' ? { toolName: value.name } : {}),
  };
}

function findMessages(value: unknown): readonly NormalizedMessage[] {
  const messages: NormalizedMessage[] = [];
  let visited = 0;

  function visit(candidate: unknown, depth: number): void {
    if (depth > 8 || visited >= 500) return;
    visited += 1;
    if (Array.isArray(candidate)) {
      for (const item of candidate.slice(0, 100)) visit(item, depth + 1);
      return;
    }
    if (!isRecord(candidate)) return;
    const message = normalizeMessage(candidate);
    if (message) {
      messages.push(message);
      return;
    }
    for (const nested of Object.values(candidate).slice(0, 100)) visit(nested, depth + 1);
  }

  visit(value, 0);
  return messages;
}

function eventMessage(event: DebuggerEvent): NormalizedMessage | undefined {
  if (!('payload' in event) || !isRecord(event.payload)) return undefined;
  const data = isRecord(event.payload.data) ? event.payload.data : event.payload;
  const source =
    event.type === 'node.started'
      ? (data.input ?? data)
      : event.type === 'node.completed'
        ? (data.output ?? data)
        : event.payload;
  const messages = findMessages(source);
  if (event.type === 'node.started') {
    return messages.findLast((message) => message.role === 'human');
  }
  return messages.at(-1);
}

function sameStep(left: InteractionStep | undefined, right: InteractionStep): boolean {
  return (
    left?.role === right.role &&
    left.content === right.content &&
    left.toolName === right.toolName &&
    JSON.stringify(left.toolNames ?? []) === JSON.stringify(right.toolNames ?? [])
  );
}

export function buildInteractionTurns(
  events: readonly DebuggerEvent[],
): readonly InteractionTurn[] {
  const turns: { number: number; runId?: string; steps: InteractionStep[] }[] = [];
  let current: (typeof turns)[number] | undefined;

  for (const event of events) {
    if (event.type === 'run.started') {
      current = { number: turns.length + 1, runId: event.runId, steps: [] };
      turns.push(current);
      continue;
    }
    current ??= { number: turns.length + 1, steps: [] };
    if (!turns.includes(current)) turns.push(current);

    const message = eventMessage(event);
    if (!message) continue;
    if (
      event.type === 'node.started' &&
      (message.role !== 'human' || current.steps.some((step) => step.role === 'human'))
    ) {
      continue;
    }
    if (
      event.type !== 'node.started' &&
      event.type !== 'node.completed' &&
      event.type !== 'run.completed'
    ) {
      continue;
    }

    const nodeId =
      'nodeId' in event
        ? event.nodeId
        : message.role === 'tool'
          ? 'tools'
          : message.role === 'human'
            ? '__start__'
            : 'agent';
    const step: InteractionStep = {
      id: `${event.eventId}:${message.role}`,
      eventId: event.eventId,
      nodeId,
      ...message,
    };
    if (!sameStep(current.steps.at(-1), step)) current.steps.push(step);
  }

  return turns.filter((turn) => turn.steps.length > 0);
}

export function InteractionTrace({
  events,
  onSelect,
}: {
  readonly events: readonly DebuggerEvent[];
  readonly onSelect: (eventId: string) => void;
}) {
  const { t } = useTranslation();
  const turns = buildInteractionTurns(events);

  if (turns.length === 0) {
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
  const isFinalAi = step.role === 'ai' && Boolean(step.content) && !step.toolNames?.length;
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
          ) : step.toolNames?.length ? (
            <p className="mt-2 text-sm text-muted-foreground">
              {t('trace.callingTools', { tools: step.toolNames.join(', ') })}
            </p>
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
        <Wrench aria-hidden="true" className="size-3.5" />
      </span>
    );
  }
  return (
    <span className="grid size-7 place-items-center rounded-full border border-fuchsia-500/70 bg-fuchsia-50 text-fuchsia-700">
      <Bot aria-hidden="true" className="size-3.5" />
    </span>
  );
}
