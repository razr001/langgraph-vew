'use client';

import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { Box } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { PayloadViewer } from './payload-viewer';

function eventSubject(event: DebuggerEvent): string {
  if ('nodeId' in event && typeof event.nodeId === 'string') return event.nodeId;
  if (event.type === 'run.started') return event.runId;
  return event.type;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readTextContent(content: unknown): string | undefined {
  if (typeof content === 'string') return content.trim() || undefined;
  if (!Array.isArray(content)) return undefined;

  const text = content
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

export function extractAssistantResponse(value: unknown): string | undefined {
  let latest: string | undefined;
  let visited = 0;
  const seen = new WeakSet<object>();

  function visit(candidate: unknown, depth: number): void {
    if (depth > 8 || visited >= 500) return;
    visited += 1;
    if (Array.isArray(candidate)) {
      for (const item of candidate.slice(0, 100)) visit(item, depth + 1);
      return;
    }
    if (!isRecord(candidate) || seen.has(candidate)) return;
    seen.add(candidate);

    const role = candidate.type ?? candidate.role;
    if (role === 'ai' || role === 'assistant') {
      latest = readTextContent(candidate.content) ?? latest;
      return;
    }
    for (const nested of Object.values(candidate).slice(0, 100)) visit(nested, depth + 1);
  }

  visit(value, 0);
  return latest;
}

export function RunInspector({ event }: { readonly event: DebuggerEvent | undefined }) {
  const { t } = useTranslation();
  if (!event) {
    return (
      <div className="grid min-h-44 place-items-center p-6 text-center">
        <div>
          <Box aria-hidden="true" className="mx-auto mb-3 size-8 text-muted-foreground/55" />
          <h3 className="text-sm font-medium">{t('inspector.empty.title')}</h3>
          <p className="mx-auto mt-1 max-w-52 text-xs leading-5 text-muted-foreground">
            {t('inspector.empty.description')}
          </p>
        </div>
      </div>
    );
  }

  const assistantResponse = extractAssistantResponse(
    'payload' in event ? event.payload : undefined,
  );

  return (
    <div className="space-y-4 p-4">
      <div>
        <p className="font-mono text-sm font-semibold">{eventSubject(event)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{event.type}</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        <Metric label={t('inspector.timing')} value={undefined} />
        <Metric label={t('inspector.usage')} value={undefined} />
        <Metric label={t('inspector.logs')} value={undefined} />
        <Metric label={t('inspector.sequence')} value={String(event.sequence)} />
      </dl>
      {assistantResponse ? (
        <section className="rounded-md border bg-muted/35 p-3">
          <h3 className="text-xs font-medium text-muted-foreground">{t('inspector.response')}</h3>
          <p className="mt-2 text-sm leading-6 whitespace-pre-wrap">{assistantResponse}</p>
        </section>
      ) : null}
      <PayloadViewer value={event} />
    </div>
  );
}

function Metric({ label, value }: { readonly label: string; readonly value: string | undefined }) {
  const { t } = useTranslation();
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium">{value ?? t('inspector.notReported')}</dd>
    </div>
  );
}
