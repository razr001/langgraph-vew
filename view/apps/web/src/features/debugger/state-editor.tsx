import { Button } from '@langgraph-view/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { StateDiff } from './state-diff.js';
import { matchesJsonSchema } from './json-schema.js';

export function StateEditor({
  initialValue,
  onSubmit,
  schema,
}: {
  readonly initialValue: unknown;
  readonly onSubmit: (value: unknown) => void;
  readonly schema?: Readonly<Record<string, unknown>> | undefined;
}) {
  const { t } = useTranslation();
  const [source, setSource] = useState(JSON.stringify(initialValue, null, 2));
  const [preview, setPreview] = useState<unknown>();
  const [error, setError] = useState<'json' | 'schema'>();

  function createPreview() {
    try {
      const value = JSON.parse(source) as unknown;
      if (schema && !matchesJsonSchema(value, schema)) {
        setPreview(undefined);
        setError('schema');
        return;
      }
      setPreview(value);
      setError(undefined);
    } catch {
      setPreview(undefined);
      setError('json');
    }
  }

  return (
    <section className="space-y-3">
      <label className="grid gap-1 text-xs font-medium">
        {t('checkpoint.editor.label')}
        <textarea
          className="field-input min-h-40 font-mono text-xs"
          onChange={(event) => {
            setSource(event.target.value);
          }}
          value={source}
        />
      </label>
      {error ? (
        <p className="text-xs text-red-600" role="alert">
          {t(error === 'schema' ? 'checkpoint.editor.schemaMismatch' : 'checkpoint.editor.invalid')}
        </p>
      ) : null}
      <Button onClick={createPreview} size="sm" variant="outline">
        {t('checkpoint.editor.preview')}
      </Button>
      {preview !== undefined ? (
        <>
          <StateDiff after={preview} before={initialValue} />
          <Button
            onClick={() => {
              onSubmit(preview);
            }}
            size="sm"
          >
            {t('checkpoint.editor.apply')}
          </Button>
        </>
      ) : null}
    </section>
  );
}
