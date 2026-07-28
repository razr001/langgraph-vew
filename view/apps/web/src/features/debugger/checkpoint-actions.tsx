import { Button } from '@langgraph-view/ui';
import { GitBranch, History, Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmationDialog } from './confirmation-dialog.js';

export type CheckpointAction = 'fork' | 'replay' | 'resume';

export function CheckpointActions({
  supported = { fork: true, replay: true, resume: true },
  onAction,
}: {
  readonly onAction: (action: CheckpointAction) => void;
  readonly supported?: Readonly<Record<CheckpointAction, boolean>>;
}) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<CheckpointAction>();
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!supported.resume}
          onClick={() => {
            setPending('resume');
          }}
          size="sm"
          variant="outline"
        >
          <Play aria-hidden="true" />
          {t('checkpoint.action.resume')}
        </Button>
        <Button
          disabled={!supported.replay}
          onClick={() => {
            setPending('replay');
          }}
          size="sm"
          variant="outline"
        >
          <History aria-hidden="true" />
          {t('checkpoint.action.replay')}
        </Button>
        <Button
          disabled={!supported.fork}
          onClick={() => {
            setPending('fork');
          }}
          size="sm"
          variant="outline"
        >
          <GitBranch aria-hidden="true" />
          {t('checkpoint.action.fork')}
        </Button>
      </div>
      {pending ? (
        <ConfirmationDialog
          action={pending}
          onCancel={() => {
            setPending(undefined);
          }}
          onConfirm={() => {
            onAction(pending);
            setPending(undefined);
          }}
        />
      ) : null}
    </>
  );
}
