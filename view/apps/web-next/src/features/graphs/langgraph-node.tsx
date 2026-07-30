'use client';

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@langgraph-view/ui';
import type { Node, NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { Flag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { nextBreakpointKind, type BreakpointKind } from './breakpoint-model';
import type { GraphNodeVariant } from './graph-layout';

export interface LangGraphNodeData extends Record<string, unknown> {
  readonly label: string;
  readonly variant: GraphNodeVariant;
  readonly breakpoint?: BreakpointKind | undefined;
  readonly canBreakpoint?: boolean | undefined;
  readonly onToggleBreakpoint?:
    ((nodeId: string, kind: BreakpointKind | 'clear') => void) | undefined;
}

export type LangGraphNodeModel = Node<LangGraphNodeData, 'langgraph'>;

export function LangGraphNode({ data, id, selected }: NodeProps<LangGraphNodeModel>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const breakpoint = data.breakpoint;
  const toggle = data.onToggleBreakpoint;
  const canBreakpoint =
    data.variant !== 'terminal' && data.canBreakpoint !== false && toggle !== undefined;
  const isActive = breakpoint !== undefined;
  const isBefore = breakpoint === 'before' || breakpoint === 'both';
  const isAfter = breakpoint === 'after' || breakpoint === 'both';

  function apply(kind: BreakpointKind | 'clear') {
    setOpen(false);
    toggle?.(id, kind);
  }

  return (
    <div
      className={`langgraph-node langgraph-node-${data.variant}${isActive ? ' langgraph-node-breakpoint' : ''}${selected ? ' is-selected' : ''}`}
      data-breakpoint={breakpoint ?? null}
    >
      <Handle
        className="langgraph-node-handle"
        id="target-top"
        position={Position.Top}
        type="target"
      />
      <Handle
        className="langgraph-node-handle"
        id="source-top"
        position={Position.Top}
        type="source"
      />
      <Handle
        className="langgraph-node-handle"
        id="source-left"
        position={Position.Left}
        type="source"
      />
      <span className="langgraph-node-label">{data.label}</span>
      <Handle
        className="langgraph-node-handle"
        id="source-right"
        position={Position.Right}
        type="source"
      />
      <Handle
        className="langgraph-node-handle"
        id="target-bottom"
        position={Position.Bottom}
        type="target"
      />
      <Handle
        className="langgraph-node-handle"
        id="source-bottom"
        position={Position.Bottom}
        type="source"
      />
      {canBreakpoint ? (
        <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              aria-label={t('breakpoint.toggle')}
              className={`langgraph-node-breakpoint-toggle${isActive ? ' is-active' : ''}`}
              onClick={(event) => {
                event.stopPropagation();
              }}
              type="button"
            >
              <Flag aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" sideOffset={4}>
            <DropdownMenuLabel>{t('breakpoint.title')}</DropdownMenuLabel>
            <DropdownMenuCheckboxItem
              checked={isBefore}
              onCheckedChange={() => {
                apply(nextBreakpointKind(breakpoint, 'before'));
              }}
            >
              {t('breakpoint.before')}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={isAfter}
              onCheckedChange={() => {
                apply(nextBreakpointKind(breakpoint, 'after'));
              }}
            >
              {t('breakpoint.after')}
            </DropdownMenuCheckboxItem>
            {isActive ? (
              <button
                className="langgraph-node-breakpoint-clear"
                onClick={(event) => {
                  event.stopPropagation();
                  apply('clear');
                }}
                type="button"
              >
                {t('breakpoint.clear')}
              </button>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}
