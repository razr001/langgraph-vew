import { Button } from '@langgraph-view/ui';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { matchesJsonSchema } from '../debugger/json-schema.js';
import { MessageEditor, SchemaField, type MessageInput } from './run-input-fields.js';
import {
  createInitialRunInput,
  createRunInputModel,
  isJsonObject,
  type JsonObject,
} from './run-input-schema.js';

function messagesFrom(value: Readonly<Record<string, unknown>>): readonly MessageInput[] {
  if (!Array.isArray(value.messages)) return [];
  return value.messages.flatMap((message) =>
    isJsonObject(message) && typeof message.role === 'string' && typeof message.content === 'string'
      ? [{ role: message.role, content: message.content }]
      : [],
  );
}

export function RunInputEditor({
  disabled = false,
  inputSchema,
  onSubmit,
  stateSchema,
}: {
  readonly disabled?: boolean | undefined;
  readonly inputSchema?: JsonObject | undefined;
  readonly onSubmit: (value: Readonly<Record<string, unknown>>) => void;
  readonly stateSchema?: JsonObject | undefined;
}) {
  const { t } = useTranslation();
  const model = useMemo(
    () => createRunInputModel(inputSchema, stateSchema),
    [inputSchema, stateSchema],
  );
  const [value, setValue] = useState<Record<string, unknown>>(() => createInitialRunInput(model));
  const [rawMode, setRawMode] = useState(false);
  const [rawSource, setRawSource] = useState('');
  const [invalidFields, setInvalidFields] = useState<ReadonlySet<string>>(new Set());
  const [formError, setFormError] = useState(false);

  useEffect(() => {
    const initialValue = createInitialRunInput(model);
    setValue(initialValue);
    setRawSource(JSON.stringify(initialValue, null, 2));
    setInvalidFields(new Set());
    setFormError(false);
  }, [model]);

  function updateField(key: string, nextValue: unknown) {
    setValue((current) => ({ ...current, [key]: nextValue }));
    setInvalidFields((current) => {
      if (!current.has(key)) return current;
      const next = new Set(current);
      next.delete(key);
      return next;
    });
  }

  function removeField(key: string) {
    setValue((current) =>
      Object.fromEntries(Object.entries(current).filter(([fieldKey]) => fieldKey !== key)),
    );
  }

  function submitStructured() {
    if (!matchesJsonSchema(value, model.schema)) {
      setFormError(true);
      return;
    }
    setFormError(false);
    onSubmit(value);
  }

  function submitRaw() {
    try {
      const parsed = JSON.parse(rawSource) as unknown;
      if (!isJsonObject(parsed) || !matchesJsonSchema(parsed, model.schema)) {
        setFormError(true);
        return;
      }
      setValue({ ...parsed });
      setFormError(false);
      onSubmit(parsed);
    } catch {
      setFormError(true);
    }
  }

  return (
    <section aria-labelledby="run-input-title" className="bg-card">
      <header className="flex items-start justify-between gap-3 border-b px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold" id="run-input-title">
            {t('run.input.title')}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{t('run.input.description')}</p>
        </div>
        <Button
          onClick={() => {
            if (rawMode) {
              try {
                const parsed = JSON.parse(rawSource) as unknown;
                if (!isJsonObject(parsed)) throw new Error('INPUT_NOT_OBJECT');
                setValue({ ...parsed });
                setFormError(false);
                setRawMode(false);
              } catch {
                setFormError(true);
              }
            } else {
              setRawSource(JSON.stringify(value, null, 2));
              setRawMode(true);
            }
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          {rawMode ? t('run.input.viewStructured') : t('run.input.viewRaw')}
        </Button>
      </header>

      <div className="max-h-96 overflow-y-auto px-4 py-3">
        {rawMode ? (
          <label className="grid gap-1.5 text-xs font-medium">
            {t('run.input')}
            <textarea
              aria-label={t('run.input')}
              className="field-input min-h-44 resize-y py-2 font-mono text-xs"
              onChange={(event) => {
                setRawSource(event.target.value);
                setFormError(false);
              }}
              spellCheck={false}
              value={rawSource}
            />
          </label>
        ) : (
          <div className="grid gap-4">
            {model.fields.map((field) =>
              field.key === 'messages' ? (
                <MessageEditor
                  key={field.key}
                  messages={messagesFrom(value)}
                  onChange={(messages) => {
                    updateField(field.key, messages);
                  }}
                />
              ) : (
                <SchemaField
                  field={field}
                  invalid={invalidFields.has(field.key)}
                  key={field.key}
                  onRemove={() => {
                    removeField(field.key);
                  }}
                  onUpdate={(nextValue) => {
                    updateField(field.key, nextValue);
                  }}
                  onValidationChange={(invalid) => {
                    setInvalidFields((current) => {
                      const next = new Set(current);
                      if (invalid) next.add(field.key);
                      else next.delete(field.key);
                      return next;
                    });
                  }}
                  value={value[field.key]}
                />
              ),
            )}
          </div>
        )}
        {formError || invalidFields.size > 0 ? (
          <p className="mt-3 text-xs text-red-600" role="alert">
            {t('run.input.invalid')}
          </p>
        ) : null}
      </div>

      <footer className="flex justify-end border-t px-4 py-3">
        <Button
          disabled={disabled || invalidFields.size > 0}
          onClick={rawMode ? submitRaw : submitStructured}
          type="button"
        >
          {disabled ? t('run.running') : t('run.input.submit')}
        </Button>
      </footer>
    </section>
  );
}
