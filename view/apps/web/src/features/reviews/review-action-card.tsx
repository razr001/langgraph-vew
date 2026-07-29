import type { HitlAction, HitlDecisionType } from '@langgraph-view/langgraph-client';
import { Button } from '@langgraph-view/ui';
import { useTranslation } from 'react-i18next';

import type { ReviewDecisionDraft } from './review-decisions.js';

export function ReviewActionCard({
  action,
  decision,
  onChange,
}: {
  readonly action: HitlAction;
  readonly decision: ReviewDecisionDraft | undefined;
  readonly onChange: (decision: ReviewDecisionDraft) => void;
}) {
  const { t } = useTranslation();

  function select(type: HitlDecisionType) {
    if (type === 'approve') onChange({ type });
    if (type === 'edit') {
      onChange({ type, argumentsSource: JSON.stringify(action.arguments, null, 2) });
    }
    if (type === 'reject' || type === 'respond') onChange({ type, message: '' });
  }

  return (
    <article className="space-y-3 border-l-2 border-primary/30 pl-3">
      <div>
        <h4 className="font-mono text-sm font-semibold">{action.name}</h4>
        {action.description ? (
          <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">
            {action.description}
          </p>
        ) : null}
      </div>
      <pre className="max-h-40 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">
        {JSON.stringify(action.arguments, null, 2)}
      </pre>
      <div className="flex flex-wrap gap-2">
        {action.allowedDecisions.map((type) => (
          <Button
            aria-pressed={decision?.type === type}
            key={type}
            onClick={() => {
              select(type);
            }}
            size="sm"
            variant={decision?.type === type ? 'default' : 'outline'}
          >
            {t(`review.decision.${type}`)}
          </Button>
        ))}
      </div>
      {decision?.type === 'edit' ? (
        <label className="grid gap-1 text-xs font-medium">
          {t('review.edit.arguments')}
          <textarea
            className="field-input min-h-28 font-mono text-xs"
            onChange={(event) => {
              onChange({ type: 'edit', argumentsSource: event.target.value });
            }}
            value={decision.argumentsSource}
          />
        </label>
      ) : null}
      {decision?.type === 'reject' || decision?.type === 'respond' ? (
        <label className="grid gap-1 text-xs font-medium">
          {t(decision.type === 'reject' ? 'review.reject.message' : 'review.respond.message')}
          <textarea
            className="field-input min-h-20 text-xs"
            onChange={(event) => {
              onChange({ type: decision.type, message: event.target.value });
            }}
            value={decision.message}
          />
        </label>
      ) : null}
    </article>
  );
}
