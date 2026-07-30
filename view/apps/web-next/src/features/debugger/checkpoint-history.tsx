'use client';

import { GitCommitHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ThreadTask } from '@langgraph-view/langgraph-client';

export interface CheckpointView {
  readonly checkpointId: string;
  readonly parentCheckpointId?: string | undefined;
  readonly createdAt: string;
  readonly values: unknown;
  readonly nextNodeIds?: readonly string[] | undefined;
  readonly metadata?: Readonly<Record<string, unknown>> | undefined;
  readonly tasks?: readonly ThreadTask[] | undefined;
}

export function CheckpointHistory({
  checkpoints,
  onSelect,
  selectedCheckpointId,
}: {
  readonly checkpoints: readonly CheckpointView[];
  readonly onSelect: (checkpointId: string) => void;
  readonly selectedCheckpointId: string | undefined;
}) {
  const { t } = useTranslation();
  const visibleCheckpoints = checkpoints.slice(0, 200);
  return (
    <section aria-labelledby="checkpoint-history-title">
      <h3 className="text-sm font-semibold" id="checkpoint-history-title">
        {t('checkpoint.history')}
      </h3>
      <div className="mt-2 max-h-72 space-y-1 overflow-auto">
        {visibleCheckpoints.map((checkpoint) => (
          <button
            aria-current={checkpoint.checkpointId === selectedCheckpointId ? 'step' : undefined}
            className="timeline-event flex w-full items-start gap-2 rounded-md border p-2 text-left text-xs hover:bg-muted aria-[current=step]:border-primary aria-[current=step]:bg-primary/8"
            key={checkpoint.checkpointId}
            onClick={() => {
              onSelect(checkpoint.checkpointId);
            }}
            type="button"
          >
            <GitCommitHorizontal aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0">
              <span className="block truncate font-mono">{checkpoint.checkpointId}</span>
              <span className="block text-muted-foreground">
                {checkpoint.parentCheckpointId
                  ? t('checkpoint.parent', {
                      checkpointId: checkpoint.parentCheckpointId,
                    })
                  : t('checkpoint.root')}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
