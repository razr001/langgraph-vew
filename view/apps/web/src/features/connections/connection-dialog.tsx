import { zodResolver } from '@hookform/resolvers/zod';
import type { MessageKey } from '@langgraph-view/i18n';
import type { CapabilitySet } from '@langgraph-view/langgraph-client';
import { Button } from '@langgraph-view/ui';
import { CheckCircle2, X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import * as z from 'zod';

const connectionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(['local', 'docker', 'remote']),
  url: z.url().max(2048),
  apiKey: z.string().max(4096),
});

type ConnectionForm = z.infer<typeof connectionSchema>;
type Request = typeof fetch;
interface ConnectionResult {
  readonly id: string;
  readonly name: string;
  readonly capabilities: CapabilitySet;
}

const errorMessages = {
  CONNECTION_INPUT_INVALID: 'connection.error.CONNECTION_INPUT_INVALID',
  CONNECTION_TARGET_REJECTED: 'connection.error.CONNECTION_TARGET_REJECTED',
  UPSTREAM_CONTRACT_INVALID: 'connection.error.UPSTREAM_CONTRACT_INVALID',
  UPSTREAM_UNREACHABLE: 'connection.error.UPSTREAM_UNREACHABLE',
} as const satisfies Record<string, MessageKey>;

export interface ConnectionDialogProps {
  readonly onClose: () => void;
  readonly onConnected?: (connection: ConnectionResult) => void;
  readonly request?: Request;
}

export function ConnectionDialog({ onClose, onConnected, request = fetch }: ConnectionDialogProps) {
  const { t } = useTranslation();
  const [errorKey, setErrorKey] = useState<MessageKey>();
  const [isVerified, setIsVerified] = useState(false);
  const [unsupportedCapabilities, setUnsupportedCapabilities] = useState<string[]>([]);
  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
  } = useForm<ConnectionForm>({
    defaultValues: {
      name: 'Local graph',
      kind: 'local',
      url: 'http://127.0.0.1:2024',
      apiKey: '',
    },
    resolver: zodResolver(connectionSchema),
  });

  async function submit(values: ConnectionForm) {
    setErrorKey(undefined);
    try {
      const response = await request('/api/connections', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...values, apiKey: values.apiKey || undefined }),
      });
      if (!response.ok) {
        const payload = (await response.json()) as { error?: { code?: string } };
        const code = payload.error?.code ?? 'UPSTREAM_UNREACHABLE';
        setErrorKey(
          code in errorMessages
            ? errorMessages[code as keyof typeof errorMessages]
            : 'connection.error.UPSTREAM_UNREACHABLE',
        );
        return;
      }
      const payload = (await response.json()) as { data: ConnectionResult };
      setUnsupportedCapabilities(
        Object.entries(payload.data.capabilities)
          .filter(([, capability]) => !capability.supported)
          .map(([name]) => name),
      );
      onConnected?.(payload.data);
      setIsVerified(true);
    } catch {
      setErrorKey('connection.error.UPSTREAM_UNREACHABLE');
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4">
      <section
        aria-labelledby="connection-dialog-title"
        aria-modal="true"
        className="w-full max-w-lg rounded-lg border bg-card shadow-2xl"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b px-5 py-4">
          <div>
            <h2 className="font-semibold" id="connection-dialog-title">
              {t('connection.title')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('connection.description')}</p>
          </div>
          <Button aria-label={t('connection.cancel')} onClick={onClose} size="icon" variant="ghost">
            <X aria-hidden="true" className="size-4" />
          </Button>
        </header>

        {isVerified ? (
          <div className="grid min-h-64 place-items-center p-8 text-center">
            <div>
              <CheckCircle2 aria-hidden="true" className="mx-auto size-10 text-emerald-500" />
              <p className="mt-3 font-semibold">{t('connection.success')}</p>
              {unsupportedCapabilities.length ? (
                <div className="mt-4 rounded-md border bg-muted/50 p-3 text-left">
                  <p className="text-sm font-medium">{t('connection.capabilities.limited')}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {t('connection.capabilities.unsupported', {
                      capabilities: unsupportedCapabilities.join(', '),
                    })}
                  </p>
                </div>
              ) : null}
              <Button className="mt-5" onClick={onClose} type="button">
                {t('connection.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <form className="space-y-4 p-5" onSubmit={(event) => void handleSubmit(submit)(event)}>
            <Field error={errors.name !== undefined} label={t('connection.name')}>
              <input className="field-input" {...register('name')} />
            </Field>
            <Field error={errors.kind !== undefined} label={t('connection.kind')}>
              <select className="field-input" {...register('kind')}>
                <option value="local">{t('connection.kind.local')}</option>
                <option value="docker">{t('connection.kind.docker')}</option>
                <option value="remote">{t('connection.kind.remote')}</option>
              </select>
            </Field>
            <Field error={errors.url !== undefined} label={t('connection.url')}>
              <input className="field-input font-mono" inputMode="url" {...register('url')} />
            </Field>
            <Field error={errors.apiKey !== undefined} label={t('connection.apiKey')}>
              <input
                autoComplete="off"
                className="field-input"
                type="password"
                {...register('apiKey')}
              />
            </Field>
            {errorKey ? (
              <p className="text-sm text-red-600" role="alert">
                {t(errorKey)}
              </p>
            ) : null}
            <footer className="flex justify-end gap-2 border-t pt-4">
              <Button onClick={onClose} type="button" variant="ghost">
                {t('connection.cancel')}
              </Button>
              <Button disabled={isSubmitting} type="submit">
                {isSubmitting ? t('connection.connecting') : t('connection.save')}
              </Button>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}

function Field({
  children,
  error,
  label,
}: {
  readonly children: React.ReactElement;
  readonly error: boolean;
  readonly label: string;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      {children}
      {error ? <span className="sr-only">{label}</span> : null}
    </label>
  );
}
