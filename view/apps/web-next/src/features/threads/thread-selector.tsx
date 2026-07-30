'use client';

import type { Thread } from '@langgraph-view/langgraph-client';
import { Button } from '@langgraph-view/ui';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, MessageCircle, Plus, RefreshCw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

export function ThreadSelector({
  activeThreadId,
  assistantName,
  connectionId,
  graphId,
  onSelect,
}: {
  readonly activeThreadId?: string | undefined;
  readonly assistantName: string;
  readonly connectionId: string;
  readonly graphId: string;
  readonly onSelect: (threadId: string | undefined) => void;
}) {
  const { i18n, t } = useTranslation();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        detailsRef.current &&
        !detailsRef.current.contains(event.target)
      ) {
        detailsRef.current.removeAttribute('open');
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') detailsRef.current?.removeAttribute('open');
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);
  const threads = useQuery({
    queryKey: ['threads', connectionId, graphId],
    queryFn: async () => {
      const response = await fetch(
        `/api/connections/${connectionId}/threads?graphId=${encodeURIComponent(graphId)}`,
      );
      if (!response.ok) throw new Error('THREADS_FAILED');
      return ((await response.json()) as { data: readonly Thread[] }).data;
    },
  });
  const select = (threadId: string | undefined) => {
    detailsRef.current?.removeAttribute('open');
    onSelect(threadId);
  };

  return (
    <div className="relative flex min-w-0 items-center gap-2">
      <details className="group min-w-0" ref={detailsRef}>
        <summary className="flex min-w-0 cursor-pointer list-none items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium hover:bg-muted">
          <span className="truncate">
            {activeThreadId
              ? t('trace.thread', { threadId: activeThreadId })
              : t('trace.thread.empty')}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="absolute top-full left-0 z-50 mt-1 max-h-[min(36rem,70vh)] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-md border bg-card shadow-lg">
          <div className="sticky top-0 flex items-center justify-between border-b bg-card px-4 py-3">
            <p className="text-sm font-semibold">{t('thread.history')}</p>
            <span className="text-xs text-muted-foreground">{threads.data?.length ?? 0}</span>
          </div>
          {threads.isPending ? <ThreadLoading label={t('thread.loading')} /> : null}
          {threads.isError ? (
            <div className="space-y-3 p-4" role="alert">
              <p className="text-sm text-red-600">{t('thread.error')}</p>
              <Button
                onClick={() => {
                  void threads.refetch();
                }}
                size="sm"
                variant="outline"
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                {t('thread.retry')}
              </Button>
            </div>
          ) : null}
          {threads.data?.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">{t('thread.empty')}</p>
          ) : null}
          <div className="divide-y">
            {threads.data?.map((thread) => (
              <button
                aria-current={thread.threadId === activeThreadId ? 'true' : undefined}
                className="flex w-full gap-3 px-4 py-3 text-left hover:bg-muted/55 aria-current:bg-sky-50"
                key={thread.threadId}
                onClick={() => {
                  select(thread.threadId);
                }}
                type="button"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                  <MessageCircle aria-hidden="true" className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-sm">{thread.threadId}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="rounded border px-1.5 py-0.5">{assistantName}</span>
                    <span>{formatRelativeTime(thread.updatedAt, i18n.resolvedLanguage)}</span>
                    <span>{t(`thread.status.${thread.status}`)}</span>
                  </span>
                </span>
                {thread.threadId === activeThreadId ? (
                  <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-primary" />
                ) : null}
              </button>
            ))}
          </div>
        </div>
      </details>
      <Button
        aria-label={t('thread.new')}
        onClick={() => {
          select(undefined);
        }}
        size="icon"
        variant="outline"
      >
        <Plus aria-hidden="true" className="size-4" />
      </Button>
    </div>
  );
}

function ThreadLoading({ label }: { readonly label: string }) {
  return (
    <div aria-label={label} className="space-y-3 p-4">
      {Array.from({ length: 3 }, (_, index) => (
        <div className="h-14 animate-pulse rounded bg-muted" key={index} />
      ))}
    </div>
  );
}

function formatRelativeTime(value: string, locale: string | undefined): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value;
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const absolute = Math.abs(seconds);
  const [amount, unit]: [number, Intl.RelativeTimeFormatUnit] =
    absolute >= 86_400
      ? [Math.round(seconds / 86_400), 'day']
      : absolute >= 3_600
        ? [Math.round(seconds / 3_600), 'hour']
        : absolute >= 60
          ? [Math.round(seconds / 60), 'minute']
          : [seconds, 'second'];
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(amount, unit);
}
