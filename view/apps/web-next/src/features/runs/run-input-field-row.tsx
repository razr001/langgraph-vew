'use client';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@langgraph-view/ui';
import {
  Braces,
  ChevronDown,
  ChevronRight,
  Hash,
  List,
  MessageSquare,
  ToggleLeft,
  Type as TypeIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { RunInputField } from './run-input-schema';

const fieldIcons = {
  boolean: ToggleLeft,
  enum: List,
  messages: MessageSquare,
  number: Hash,
  structured: Braces,
  text: TypeIcon,
} as const;

interface RunInputFieldRowProps {
  readonly children: ReactNode;
  readonly expanded: boolean;
  readonly field: RunInputField;
  readonly onToggle: () => void;
}

export function RunInputFieldRow({ children, expanded, field, onToggle }: RunInputFieldRowProps) {
  const { t } = useTranslation();
  const status = t(field.required ? 'run.input.required' : 'run.input.optional');
  const FieldIcon = fieldIcons[field.kind];

  return (
    <Collapsible
      onOpenChange={() => {
        onToggle();
      }}
      open={expanded}
    >
      <CollapsibleTrigger asChild>
        <button
          aria-label={`${field.label}, ${status}`}
          className={`flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-muted/50 ${
            expanded ? 'bg-muted/60' : 'bg-background'
          }`}
          type="button"
        >
          <FieldIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
            data-field-kind={field.kind}
            strokeWidth={1.8}
          />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{field.label}</span>
          <span className="shrink-0 rounded-md border bg-background px-1.5 py-0.5 text-xs text-muted-foreground">
            {status}
          </span>
          {expanded ? (
            <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
          ) : (
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
          )}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t bg-background px-3 py-3">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
