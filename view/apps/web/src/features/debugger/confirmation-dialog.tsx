import { Button } from '@langgraph-view/ui';
import { useTranslation } from 'react-i18next';

export function ConfirmationDialog({
  action,
  onCancel,
  onConfirm,
}: {
  readonly action: 'fork' | 'replay' | 'resume';
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/55 p-4">
      <section aria-modal="true" className="max-w-md rounded-lg border bg-card p-5" role="dialog">
        <h3 className="font-semibold">{t(`checkpoint.confirm.${action}`)}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{t('checkpoint.confirm.description')}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={onCancel} variant="ghost">
            {t('connection.cancel')}
          </Button>
          <Button onClick={onConfirm} variant="destructive">
            {t(`checkpoint.action.confirm.${action}`)}
          </Button>
        </div>
      </section>
    </div>
  );
}
