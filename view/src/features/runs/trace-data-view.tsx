'use client';

import { useTranslation } from 'react-i18next';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function scalarText(value: unknown, fallback: string): string {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : fallback;
}

function messageRole(value: Record<string, unknown>): 'human' | 'ai' | 'tool' | undefined {
  const role = value.type ?? value.role;
  if (role === 'human' || role === 'user') return 'human';
  if (role === 'ai' || role === 'assistant') return 'ai';
  if (role === 'tool') return 'tool';
  return undefined;
}

function contentText(value: unknown): string | undefined {
  if (typeof value === 'string') return value || undefined;
  if (!Array.isArray(value)) return undefined;
  const text = value
    .flatMap((part) =>
      isRecord(part) && typeof part.text === 'string'
        ? [part.text]
        : typeof part === 'string'
          ? [part]
          : [],
    )
    .join('\n');
  return text || undefined;
}

function collectMessages(value: unknown): readonly Record<string, unknown>[] {
  const messages: Record<string, unknown>[] = [];
  let visited = 0;

  function visit(candidate: unknown, depth: number): void {
    if (depth > 8 || visited >= 500) return;
    visited += 1;
    if (Array.isArray(candidate)) {
      for (const item of candidate.slice(0, 100)) visit(item, depth + 1);
      return;
    }
    if (!isRecord(candidate)) return;
    if (messageRole(candidate)) {
      messages.push(candidate);
      return;
    }
    for (const nested of Object.values(candidate).slice(0, 100)) visit(nested, depth + 1);
  }

  visit(value, 0);
  return messages;
}

export function TraceDataView({ value }: { readonly value: unknown }) {
  if (value === undefined) {
    return <p className="text-sm text-muted-foreground">—</p>;
  }

  const messages = collectMessages(value);
  if (messages.length > 0) {
    return (
      <div className="space-y-2">
        {messages.map((message, index) => (
          <MessageCard
            key={`${messageRole(message) ?? 'message'}-${String(index)}`}
            value={message}
          />
        ))}
      </div>
    );
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return <p className="text-sm leading-6 whitespace-pre-wrap">{String(value)}</p>;
  }

  return (
    <pre className="max-h-80 overflow-auto rounded-md bg-muted/45 p-3 font-mono text-xs leading-5 whitespace-pre-wrap">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function MessageCard({ value }: { readonly value: Record<string, unknown> }) {
  const { t } = useTranslation();
  const role = messageRole(value);
  const content = contentText(value.content);
  const toolCalls = Array.isArray(value.tool_calls)
    ? value.tool_calls.filter(isRecord).slice(0, 20)
    : [];
  const label =
    role === 'human'
      ? t('trace.human')
      : role === 'tool'
        ? scalarText(value.name, t('trace.tool'))
        : t('trace.ai');

  return (
    <div className="rounded-md border bg-card px-3 py-3">
      <p className="text-xs font-semibold">{label}</p>
      {content ? <p className="mt-2 text-sm leading-6 whitespace-pre-wrap">{content}</p> : null}
      {toolCalls.map((call, index) => (
        <div
          className="mt-2 rounded-sm bg-muted/55 px-3 py-2 text-xs"
          key={`${String(index)}-${scalarText(call.id, '')}`}
        >
          <p className="font-medium">{scalarText(call.name, t('trace.tool'))}</p>
          {'args' in call ? (
            <pre className="mt-1 overflow-auto font-mono text-xs whitespace-pre-wrap">
              {JSON.stringify(call.args, null, 2)}
            </pre>
          ) : null}
        </div>
      ))}
    </div>
  );
}
