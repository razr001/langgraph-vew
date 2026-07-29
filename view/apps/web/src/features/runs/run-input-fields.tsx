import { Button } from '@langgraph-view/ui';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { isJsonObject, type RunInputField } from './run-input-schema.js';

export interface MessageInput {
  readonly content: string;
  readonly role: string;
}

export function MessageEditor({
  messages,
  onChange,
}: {
  readonly messages: readonly MessageInput[];
  readonly onChange: (messages: readonly MessageInput[]) => void;
}) {
  const { t } = useTranslation();

  function updateMessage(index: number, patch: Partial<MessageInput>) {
    onChange(
      messages.map((message, messageIndex) =>
        messageIndex === index ? { ...message, ...patch } : message,
      ),
    );
  }

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-xs font-semibold">{t('run.input.messages')}</legend>
      {messages.map((message, index) => (
        <div
          className="grid grid-cols-1 items-start gap-2 sm:grid-cols-[7rem_minmax(0,1fr)_auto]"
          key={index}
        >
          <label className="relative grid gap-1 text-xs">
            <span className="sr-only">{t('run.input.messageRole', { index: index + 1 })}</span>
            <select
              aria-label={t('run.input.messageRole', { index: index + 1 })}
              className="field-input field-select"
              onChange={(event) => {
                updateMessage(index, { role: event.target.value });
              }}
              value={message.role}
            >
              {['user', 'assistant', 'system', 'tool'].map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute top-3 right-3 size-4 text-muted-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs">
            <span className="sr-only">{t('run.input.messageContent', { index: index + 1 })}</span>
            <textarea
              aria-label={t('run.input.messageContent', { index: index + 1 })}
              className="field-input min-h-20 resize-y py-2"
              onChange={(event) => {
                updateMessage(index, { content: event.target.value });
              }}
              placeholder={t('run.input.messagePlaceholder')}
              value={message.content}
            />
          </label>
          <Button
            aria-label={t('run.input.removeMessage', { index: index + 1 })}
            className="justify-self-end"
            disabled={messages.length === 1}
            onClick={() => {
              onChange(messages.filter((_, messageIndex) => messageIndex !== index));
            }}
            size="icon"
            type="button"
            variant="ghost"
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </Button>
        </div>
      ))}
      <Button
        className="w-fit"
        onClick={() => {
          onChange([...messages, { role: 'user', content: '' }]);
        }}
        size="sm"
        type="button"
        variant="outline"
      >
        <Plus aria-hidden="true" className="size-4" />
        {t('run.input.addMessage')}
      </Button>
    </fieldset>
  );
}

export function SchemaField({
  field,
  invalid,
  onRemove,
  onUpdate,
  onValidationChange,
  value,
}: {
  readonly field: RunInputField;
  readonly invalid: boolean;
  readonly onRemove: () => void;
  readonly onUpdate: (value: unknown) => void;
  readonly onValidationChange: (invalid: boolean) => void;
  readonly value: unknown;
}) {
  const common = {
    'aria-invalid': invalid,
    'aria-label': field.label,
    className: 'field-input',
    id: `run-input-${field.key}`,
  } as const;
  const label = (
    <span>
      {field.label}
      {field.required ? <span className="ml-1 text-red-600">*</span> : null}
    </span>
  );

  if (field.type === 'boolean') {
    return (
      <label className="flex items-center gap-2 text-xs font-medium">
        <input
          aria-label={field.label}
          checked={value === true}
          className="size-4 accent-primary"
          onChange={(event) => {
            onUpdate(event.target.checked);
          }}
          type="checkbox"
        />
        {label}
      </label>
    );
  }

  if (field.type === 'object' || field.type === 'array') {
    return (
      <label className="grid gap-1.5 text-xs font-medium">
        {label}
        <textarea
          {...common}
          className={`${common.className} min-h-24 resize-y py-2 font-mono text-xs`}
          defaultValue={JSON.stringify(value ?? (field.type === 'array' ? [] : {}), null, 2)}
          onChange={(event) => {
            try {
              const parsed = JSON.parse(event.target.value) as unknown;
              const validType =
                field.type === 'array' ? Array.isArray(parsed) : isJsonObject(parsed);
              onValidationChange(!validType);
              if (validType) onUpdate(parsed);
            } catch {
              onValidationChange(true);
            }
          }}
          spellCheck={false}
        />
      </label>
    );
  }

  if (Array.isArray(field.schema.enum)) {
    return (
      <label className="grid gap-1.5 text-xs font-medium">
        {label}
        <select
          {...common}
          onChange={(event) => {
            onUpdate(event.target.value);
          }}
          value={typeof value === 'string' ? value : ''}
        >
          {!field.required ? <option value="" /> : null}
          {field.schema.enum.map((option) => (
            <option key={String(option)} value={String(option)}>
              {String(option)}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <label className="grid gap-1.5 text-xs font-medium">
      {label}
      <input
        {...common}
        onChange={(event) => {
          if (event.target.value === '' && !field.required) {
            onRemove();
            return;
          }
          if (field.type === 'number' || field.type === 'integer') {
            const parsed = Number(event.target.value);
            onValidationChange(!Number.isFinite(parsed));
            if (Number.isFinite(parsed)) onUpdate(parsed);
            return;
          }
          onUpdate(event.target.value);
        }}
        step={field.type === 'integer' ? 1 : 'any'}
        type={field.type === 'number' || field.type === 'integer' ? 'number' : 'text'}
        value={typeof value === 'string' || typeof value === 'number' ? value : ''}
      />
    </label>
  );
}
