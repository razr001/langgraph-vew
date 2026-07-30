'use client';

import {
  Button,
  Checkbox,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@langgraph-view/ui';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { isJsonObject, type RunInputField } from './run-input-schema';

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
          <Select
            onValueChange={(role) => {
              updateMessage(index, { role });
            }}
            value={message.role}
          >
            <SelectTrigger
              aria-label={t('run.input.messageRole', { index: index + 1 })}
              className="h-10"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {['user', 'assistant', 'system', 'tool'].map((role) => (
                <SelectItem key={role} value={role}>
                  {role}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Textarea
            aria-label={t('run.input.messageContent', { index: index + 1 })}
            className="min-h-20 resize-y py-2"
            onChange={(event) => {
              updateMessage(index, { content: event.target.value });
            }}
            placeholder={t('run.input.messagePlaceholder')}
            value={message.content}
          />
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
  const fieldProps = {
    'aria-invalid': invalid,
    'aria-label': field.label,
    id: `run-input-${field.key}`,
  } as const;

  if (field.type === 'boolean') {
    return (
      <Checkbox
        {...fieldProps}
        checked={value === true}
        className="size-4"
        onCheckedChange={(checked) => {
          onUpdate(checked === true);
        }}
      />
    );
  }

  if (field.type === 'object' || field.type === 'array') {
    return (
      <Textarea
        {...fieldProps}
        className="min-h-24 resize-y py-2 font-mono text-xs"
        defaultValue={JSON.stringify(value ?? (field.type === 'array' ? [] : {}), null, 2)}
        onChange={(event) => {
          try {
            const parsed = JSON.parse(event.target.value) as unknown;
            const validType = field.type === 'array' ? Array.isArray(parsed) : isJsonObject(parsed);
            onValidationChange(!validType);
            if (validType) onUpdate(parsed);
          } catch {
            onValidationChange(true);
          }
        }}
        spellCheck={false}
      />
    );
  }

  if (Array.isArray(field.schema.enum)) {
    return (
      <Select
        onValueChange={(selected) => {
          onUpdate(selected);
        }}
        value={typeof value === 'string' ? value : ''}
      >
        <SelectTrigger {...fieldProps}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {!field.required ? <SelectItem value="">{''}</SelectItem> : null}
          {field.schema.enum.map((option) => (
            <SelectItem key={String(option)} value={String(option)}>
              {String(option)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  return (
    <Input
      {...fieldProps}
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
  );
}
