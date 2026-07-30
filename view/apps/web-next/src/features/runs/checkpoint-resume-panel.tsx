'use client';

import { Button } from '@langgraph-view/ui';
import { Flag, Play, StepForward } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function CheckpointResumePanel({
  errorCode,
  isResuming,
  onContinue,
  onStep,
  pausedNodeIds,
}: {
  readonly errorCode?: string | undefined;
  readonly isResuming: boolean;
  readonly onContinue: () => void;
  readonly onStep: () => void;
  readonly pausedNodeIds: readonly string[];
}) {
  const { t } = useTranslation();
  const nodes = pausedNodeIds.length > 0 ? pausedNodeIds.join(', ') : t('breakpoint.resume.idle');
  return (
    <section aria-labelledby="checkpoint-resume-title" className="space-y-3 border-t bg-card p-4">
      <div className="flex items-center gap-2">
        <Flag aria-hidden="true" className="size-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold" id="checkpoint-resume-title">
          {t('breakpoint.resume.title')}
        </h3>
      </div>
      <p className="text-xs text-muted-foreground">{t('breakpoint.resume.hint', { nodes })}</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={isResuming} onClick={onStep} variant="outline">
          <StepForward aria-hidden="true" className="size-4" />
          {isResuming ? t('breakpoint.resume.resuming') : t('breakpoint.resume.step')}
        </Button>
        <Button disabled={isResuming} onClick={onContinue} variant="outline">
          <Play aria-hidden="true" className="size-4" />
          {isResuming ? t('breakpoint.resume.resuming') : t('breakpoint.resume.continue')}
        </Button>
      </div>
      {errorCode ? (
        <p className="text-xs text-red-600" role="alert">
          {t(`breakpoint.resume.error.${errorCode}`)}
        </p>
      ) : null}
    </section>
  );
}
