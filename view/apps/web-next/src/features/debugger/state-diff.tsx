'use client';

import {
  diffStateTree,
  type StateDiffTreeNode as StateDiffTreeNodeModel,
} from '@langgraph-view/debugger-core';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@langgraph-view/ui';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

function format(value: unknown): string {
  return value === undefined ? '-' : JSON.stringify(value);
}

export function StateDiff({
  after,
  before,
}: {
  readonly after: unknown;
  readonly before: unknown;
}) {
  const { t } = useTranslation();
  const nodes = diffStateTree(before, after);
  return (
    <section aria-labelledby="state-diff-title">
      <h3 className="text-sm font-semibold" id="state-diff-title">
        {t('checkpoint.diff')}
      </h3>
      {nodes.length ? (
        <div className="mt-2 max-h-80 overflow-auto rounded-md border">
          {nodes.map((node) => (
            <StateDiffTreeNode depth={0} key={node.path} node={node} />
          ))}
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">{t('checkpoint.noChanges')}</p>
      )}
    </section>
  );
}

function StateDiffTreeNode({
  depth,
  node,
}: {
  readonly depth: number;
  readonly node: StateDiffTreeNodeModel;
}) {
  const [expanded, setExpanded] = useState(depth === 0);
  if (node.children.length === 0) return <StateDiffLeaf node={node} />;

  return (
    <Collapsible
      className="timeline-event border-b last:border-b-0"
      data-kind={node.kind}
      onOpenChange={setExpanded}
      open={expanded}
    >
      <CollapsibleTrigger asChild>
        <button
          aria-label={node.label}
          className="flex w-full items-center gap-2 bg-muted/25 px-2 py-2 text-left text-xs hover:bg-muted/60"
          type="button"
        >
          {expanded ? (
            <ChevronDown aria-hidden="true" className="size-3.5 shrink-0" />
          ) : (
            <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
          )}
          <code className="min-w-0 break-all font-semibold" data-kind={node.kind}>
            {node.label}
          </code>
          <span className="ml-auto shrink-0 font-mono text-muted-foreground">
            {node.children.length}
          </span>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="ml-4 border-l pl-2">
        {node.children.map((child) => (
          <StateDiffTreeNode depth={depth + 1} key={child.path} node={child} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

function StateDiffLeaf({ node }: { readonly node: StateDiffTreeNodeModel }) {
  return (
    <div
      className="timeline-event grid grid-cols-[minmax(7rem,0.7fr)_minmax(0,1fr)_minmax(0,1fr)] items-start gap-2 border-b p-2 text-xs last:border-b-0"
      data-kind={node.kind}
    >
      <code className="min-w-0 break-all font-semibold" data-kind={node.kind}>
        {node.label}
      </code>
      <code className="min-w-0 whitespace-pre-wrap break-all text-red-700 dark:text-red-300">
        {'before' in node ? format(node.before) : '-'}
      </code>
      <code className="min-w-0 whitespace-pre-wrap break-all text-emerald-700 dark:text-emerald-300">
        {'after' in node ? format(node.after) : '-'}
      </code>
    </div>
  );
}
