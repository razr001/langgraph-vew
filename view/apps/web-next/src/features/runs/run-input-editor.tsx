'use client';

import { Button, Textarea } from '@langgraph-view/ui';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { matchesJsonSchema } from '../debugger/json-schema';
import { MessageEditor, SchemaField, type MessageInput } from './run-input-fields';
import { RunInputFieldRow } from './run-input-field-row';
import {
  createInitialRunInput,
  createRunInputModel,
  isJsonObject,
  type JsonObject,
} from './run-input-schema';

function messagesFrom(value: Readonly<Record<string, unknown>>): readonly MessageInput[] {
  if (!Array.isArray(value.messages)) return [];
  return value.messages.flatMap((message) =>
    isJsonObject(message) && typeof message.role === 'string' && typeof message.content === 'string'
      ? [{ role: message.role, content: message.content }]
      : [],
  );
}

export function RunInputEditor({
  inputSchema,
  onSubmit,
  onStop,
  running = false,
  stateSchema,
}: {
  readonly inputSchema?: JsonObject | undefined;
  readonly onSubmit: (value: Readonly<Record<string, unknown>>) => void;
  readonly onStop?: (() => void) | undefined;
  readonly running?: boolean | undefined;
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
  const [expandedField, setExpandedField] = useState<string>();
  const [invalidFields, setInvalidFields] = useState<ReadonlySet<string>>(new Set());
  const [formError, setFormError] = useState(false);

  useEffect(() => {
    const initialValue = createInitialRunInput(model);
    setValue(initialValue);
    setRawSource(JSON.stringify(initialValue, null, 2));
    setInvalidFields(new Set());
    setFormError(false);
    setExpandedField(undefined);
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
    <section aria-labelledby="run-input-title" className="flex min-h-0 flex-1 flex-col bg-card">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="text-base font-semibold" id="run-input-title">
          {t('run.input.title')}
        </h2>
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

      <div className="min-h-0 flex-1 overflow-y-auto" data-testid="run-input-scroll-area">
        {rawMode ? (
          <label className="m-4 grid gap-1.5 text-xs font-medium">
            {t('run.input')}
            <Textarea
              aria-label={t('run.input')}
              className="min-h-44 resize-y py-2 font-mono text-xs"
              onChange={(event) => {
                setRawSource(event.target.value);
                setFormError(false);
              }}
              spellCheck={false}
              value={rawSource}
            />
          </label>
        ) : (
          <div className="divide-y">
            {model.fields.map((field) => (
              <RunInputFieldRow
                expanded={expandedField === field.key}
                field={field}
                key={field.key}
                onToggle={() => {
                  setExpandedField((current) => (current === field.key ? undefined : field.key));
                }}
              >
                {field.key === 'messages' ? (
                  <MessageEditor
                    messages={messagesFrom(value)}
                    onChange={(messages) => {
                      updateField(field.key, messages);
                    }}
                  />
                ) : (
                  <SchemaField
                    field={field}
                    invalid={invalidFields.has(field.key)}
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
                )}
              </RunInputFieldRow>
            ))}
          </div>
        )}
        {formError || invalidFields.size > 0 ? (
          <p className="px-4 py-3 text-xs text-red-600" role="alert">
            {t('run.input.invalid')}
          </p>
        ) : null}
      </div>

      <footer className="flex shrink-0 justify-end gap-2 border-t px-4 py-3">
        <Button
          disabled={running || invalidFields.size > 0}
          onClick={rawMode ? submitRaw : submitStructured}
          type="button"
        >
          {running ? t('run.running') : t('run.input.submit')}
        </Button>
        <Button
          className="disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
          disabled={!running}
          onClick={() => {
            onStop?.();
          }}
          type="button"
          variant="destructive"
        >
          {t('run.input.stop')}
        </Button>
      </footer>
    </section>
  );
}
