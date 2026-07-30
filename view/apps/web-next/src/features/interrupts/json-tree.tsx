'use client';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@langgraph-view/ui';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';

function isContainer(
  value: unknown,
): value is readonly unknown[] | Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}

function entries(
  value: readonly unknown[] | Readonly<Record<string, unknown>>,
): readonly (readonly [string, unknown])[] {
  if (Array.isArray(value)) {
    const items = value as readonly unknown[];
    return items.map((item, index) => [String(index), item] as const);
  }
  return Object.entries(value);
}

function formatLeaf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === undefined) return 'undefined';
  return JSON.stringify(value);
}

export function JsonTree({ value }: { readonly value: unknown }) {
  if (!isContainer(value)) {
    return <code className="font-mono text-sm">{formatLeaf(value)}</code>;
  }
  return (
    <div className="divide-y rounded-md border bg-muted/20">
      {entries(value).map(([key, child]) => (
        <JsonTreeNode depth={0} key={key} label={key} value={child} />
      ))}
    </div>
  );
}

function JsonTreeNode({
  depth,
  label,
  value,
}: {
  readonly depth: number;
  readonly label: string;
  readonly value: unknown;
}) {
  const [expanded, setExpanded] = useState(depth === 0);
  if (!isContainer(value)) {
    return (
      <div className="grid grid-cols-[minmax(7rem,0.4fr)_minmax(0,1fr)] gap-4 px-4 py-2 text-sm">
        <code className="break-all font-semibold">{label}</code>
        <span className="min-w-0 break-words text-muted-foreground">{formatLeaf(value)}</span>
      </div>
    );
  }
  const children = entries(value);
  return (
    <Collapsible onOpenChange={setExpanded} open={expanded}>
      <CollapsibleTrigger asChild>
        <button
          aria-label={label}
          className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-muted/50"
          type="button"
        >
          {expanded ? (
            <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
          ) : (
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
          )}
          <code className="font-semibold">{label}</code>
          <span className="text-xs text-muted-foreground">{children.length}</span>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="ml-5 border-l">
        {children.map(([key, child]) => (
          <JsonTreeNode depth={depth + 1} key={key} label={key} value={child} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}
