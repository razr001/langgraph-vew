import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CheckpointHistory, type CheckpointView } from './checkpoint-history.js';
import { StateDiff } from './state-diff.js';

export function CheckpointPanel({
  connectionId,
  threadId,
}: {
  readonly connectionId: string;
  readonly threadId: string;
}) {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<string>();
  const query = useQuery({
    queryKey: ['checkpoints', connectionId, threadId],
    queryFn: async () => {
      const response = await fetch(
        `/api/connections/${connectionId}/threads/${threadId}/checkpoints`,
      );
      if (!response.ok) throw new Error('CHECKPOINTS_FAILED');
      return ((await response.json()) as { data: readonly CheckpointView[] }).data;
    },
  });
  useEffect(() => {
    setSelectedId(query.data?.[0]?.checkpointId);
  }, [query.data]);

  if (query.isPending) {
    return <p className="p-4 text-xs text-muted-foreground">{t('checkpoint.loading')}</p>;
  }
  if (query.isError) {
    return (
      <p className="p-4 text-xs text-red-600" role="alert">
        {t('checkpoint.error')}
      </p>
    );
  }

  const selected = query.data.find((checkpoint) => checkpoint.checkpointId === selectedId);
  const parent = query.data.find(
    (checkpoint) => checkpoint.checkpointId === selected?.parentCheckpointId,
  );
  return (
    <div className="space-y-4 border-t p-4">
      <CheckpointHistory
        checkpoints={query.data}
        onSelect={setSelectedId}
        selectedCheckpointId={selectedId}
      />
      {selected ? <StateDiff after={selected.values} before={parent?.values ?? {}} /> : null}
    </div>
  );
}
