import { Button } from '@langgraph-view/ui';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ReviewActionCard } from './review-action-card.js';
import {
  buildReviewResponses,
  createReviewDrafts,
  updateActionDecision,
  updateGenericResponse,
  type PendingReviewSnapshot,
  type ReviewBuildError,
  type ReviewResponse,
} from './review-decisions.js';

export function ReviewPanel({
  errorCode,
  isSubmitting,
  onSubmit,
  snapshot,
}: {
  readonly errorCode?: string | undefined;
  readonly isSubmitting: boolean;
  readonly onSubmit: (responses: readonly ReviewResponse[]) => void;
  readonly snapshot: PendingReviewSnapshot;
}) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState(() => createReviewDrafts(snapshot));
  const [validationError, setValidationError] = useState<ReviewBuildError>();

  function submit() {
    const result = buildReviewResponses(snapshot, drafts);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    setValidationError(undefined);
    onSubmit(result.value);
  }

  return (
    <section className="space-y-4 border-t bg-card p-4">
      <header className="flex items-start gap-3">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 text-amber-600" />
        <div>
          <h3 className="text-sm font-semibold">{t('review.title')}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{t('review.description')}</p>
        </div>
      </header>

      {snapshot.interrupts.map((interrupt, interruptIndex) => {
        const draft = drafts[interruptIndex];
        return (
          <div className="space-y-4" key={interrupt.interruptId ?? String(interruptIndex)}>
            <p className="text-xs text-muted-foreground">
              {t('review.request', {
                index: interruptIndex + 1,
                nodeId: interrupt.nodeId,
              })}
            </p>
            {interrupt.hitl && draft?.kind === 'hitl' ? (
              interrupt.hitl.actions.map((action, actionIndex) => (
                <ReviewActionCard
                  action={action}
                  decision={draft.decisions[actionIndex]}
                  key={`${action.name}:${String(actionIndex)}`}
                  onChange={(decision) => {
                    setDrafts((current) =>
                      updateActionDecision(current, interruptIndex, actionIndex, decision),
                    );
                  }}
                />
              ))
            ) : (
              <div className="space-y-3">
                <pre className="max-h-40 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">
                  {JSON.stringify(interrupt.value, null, 2)}
                </pre>
                <label className="grid gap-1 text-xs font-medium">
                  {t('review.generic.response')}
                  <textarea
                    className="field-input min-h-24 font-mono text-xs"
                    onChange={(event) => {
                      setDrafts((current) =>
                        updateGenericResponse(current, interruptIndex, event.target.value),
                      );
                    }}
                    value={draft?.kind === 'generic' ? draft.valueSource : ''}
                  />
                </label>
              </div>
            )}
          </div>
        );
      })}

      {validationError ? (
        <p className="text-xs text-red-600" role="alert">
          {t(`review.error.${validationError}`)}
        </p>
      ) : null}
      {errorCode ? (
        <p className="text-xs text-red-600" role="alert">
          {t(`review.error.${errorCode}`)}
        </p>
      ) : null}
      <Button disabled={isSubmitting} onClick={submit}>
        {isSubmitting ? t('review.submitting') : t('review.submit')}
      </Button>
    </section>
  );
}
