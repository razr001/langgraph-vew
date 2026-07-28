import type { DebuggerStatus } from '@langgraph-view/debugger-core';
import type { CapabilitySet } from '@langgraph-view/langgraph-client';
import { Button } from '@langgraph-view/ui';
import { CircleStop, Pause, Play, StepForward } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type DebugCapabilities = Pick<CapabilitySet, 'interrupt' | 'resume'>;

export function DebugToolbar({
  capabilities,
  onContinue,
  onPause,
  onStep,
  onStop,
  status,
}: {
  readonly capabilities: DebugCapabilities;
  readonly onContinue: () => void;
  readonly onPause: () => void;
  readonly onStep: () => void;
  readonly onStop: () => void;
  readonly status: DebuggerStatus;
}) {
  const { t } = useTranslation();
  const canInterrupt = capabilities.interrupt.supported;
  const canResume = capabilities.resume.supported;
  const isActive = ['running', 'interrupted', 'reconnecting', 'cancelling'].includes(status);

  return (
    <div className="space-y-2" role="toolbar" aria-label={t('debug.controls')}>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={status !== 'running' || !canInterrupt}
          onClick={onPause}
          variant="outline"
        >
          <Pause aria-hidden="true" />
          {t('debug.pause')}
        </Button>
        <Button
          disabled={status !== 'interrupted' || !canResume}
          onClick={onContinue}
          variant="outline"
        >
          <Play aria-hidden="true" />
          {t('debug.continue')}
        </Button>
        <Button
          disabled={status !== 'interrupted' || !canInterrupt || !canResume}
          onClick={onStep}
          variant="outline"
        >
          <StepForward aria-hidden="true" />
          {t('debug.step')}
        </Button>
        <Button disabled={!isActive} onClick={onStop} variant="destructive">
          <CircleStop aria-hidden="true" />
          {t('debug.stop')}
        </Button>
      </div>
      {!canInterrupt || !canResume ? (
        <p className="text-xs text-muted-foreground">{t('debug.unsupported')}</p>
      ) : null}
    </div>
  );
}
