import type { DebuggerEvent } from '@langgraph-view/debugger-core';
import { Box } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { PayloadViewer } from './payload-viewer.js';

function eventSubject(event: DebuggerEvent): string {
  if ('nodeId' in event && typeof event.nodeId === 'string') return event.nodeId;
  if (event.type === 'run.started') return event.runId;
  return event.type;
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
