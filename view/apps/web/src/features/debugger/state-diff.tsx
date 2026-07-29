import { diffState } from '@langgraph-view/debugger-core';
import { useTranslation } from 'react-i18next';

function format(value: unknown): string {
  return value === undefined ? '—' : JSON.stringify(value);
}

export function StateDiff({
  after,
  before,
}: {
  readonly after: unknown;
  readonly before: unknown;
}) {
  const { t } = useTranslation();
  const entries = diffState(before, after);
  return (
    <section aria-labelledby="state-diff-title">
      <h3 className="text-sm font-semibold" id="state-diff-title">
        {t('checkpoint.diff')}
      </h3>
      {entries.length ? (
        <div className="mt-2 max-h-80 overflow-auto rounded-md border">
          {entries.map((entry) => (
            <div
              className="timeline-event grid grid-cols-[minmax(7rem,0.7fr)_minmax(0,1fr)_minmax(0,1fr)] items-start gap-2 border-b p-2 text-xs last:border-b-0"
              data-kind={entry.kind}
              key={`${entry.kind}:${entry.path}`}
            >
              <code data-kind={entry.kind} className="min-w-0 break-all font-semibold">
                {entry.path}
              </code>
              <code className="min-w-0 whitespace-pre-wrap break-all text-red-700 dark:text-red-300">
                {'before' in entry ? format(entry.before) : '—'}
              </code>
              <code className="min-w-0 whitespace-pre-wrap break-all text-emerald-700 dark:text-emerald-300">
                {'after' in entry ? format(entry.after) : '—'}
              </code>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">{t('checkpoint.noChanges')}</p>
      )}
    </section>
  );
}
