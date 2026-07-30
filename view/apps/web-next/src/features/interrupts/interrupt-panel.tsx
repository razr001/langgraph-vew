'use client';

import { Button, Textarea } from '@langgraph-view/ui';
import { Braces, Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { InterruptResumeValue, InterruptSnapshot } from './interrupt-model';
import { JsonTree } from './json-tree';

export function InterruptPanel({
  errorCode,
  isResuming,
  onResume,
  snapshot,
}: {
  readonly errorCode?: string | undefined;
  readonly isResuming: boolean;
  readonly onResume: (values: readonly InterruptResumeValue[]) => void;
  readonly snapshot: InterruptSnapshot;
}) {
  const { t } = useTranslation();
  const [sources, setSources] = useState(() => snapshot.interrupts.map(() => '""'));
  const [invalid, setInvalid] = useState(false);

  function resume() {
    try {
      const values = snapshot.interrupts.map((interrupt, index) => ({
        interruptId: interrupt.interruptId,
        value: JSON.parse(sources[index] ?? '') as unknown,
      }));
      setInvalid(false);
      onResume(values);
    } catch {
      setInvalid(true);
    }
  }

  return (
    <section aria-labelledby="interrupt-title" className="space-y-4 border-t bg-card p-4">
      <div className="flex items-center gap-2">
        <Braces aria-hidden="true" className="size-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold" id="interrupt-title">
          {t('interrupt.state')}
        </h3>
      </div>
      <JsonTree value={snapshot.state} />

      {snapshot.interrupts.map((interrupt, index) => (
        <article className="overflow-hidden rounded-md border" key={interrupt.interruptId ?? index}>
          <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <h4 className="text-sm font-semibold">
              {t('interrupt.resumeFor', { nodeId: interrupt.nodeId })}
            </h4>
            {interrupt.interruptId ? (
              <p className="font-mono text-xs text-muted-foreground">
                {t('interrupt.id')}: <span>{interrupt.interruptId}</span>
              </p>
            ) : null}
          </header>
          <Textarea
            aria-label={t('interrupt.resumeValue', { index: index + 1 })}
            className="min-h-24 w-full resize-y border-0 bg-muted/25 p-4 font-mono text-sm outline-none focus-visible:ring-0"
            onChange={(event) => {
              setSources((current) =>
                current.map((source, sourceIndex) =>
                  sourceIndex === index ? event.target.value : source,
                ),
              );
            }}
            spellCheck={false}
            value={sources[index]}
          />
        </article>
      ))}

      {invalid ? (
        <p className="text-xs text-red-600" role="alert">
          {t('interrupt.error.invalidJson')}
        </p>
      ) : null}
      {errorCode ? (
        <p className="text-xs text-red-600" role="alert">
          {t(`interrupt.error.${errorCode}`)}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button disabled={isResuming} onClick={resume}>
          <Play aria-hidden="true" className="size-4" />
          {isResuming ? t('interrupt.resuming') : t('interrupt.resume')}
        </Button>
      </div>
    </section>
  );
}
