import { Handle, Position } from '@xyflow/react';

import type { Node, NodeProps } from '@xyflow/react';
import type { GraphNodeVariant } from './graph-layout.js';

export interface LangGraphNodeData extends Record<string, unknown> {
  readonly label: string;
  readonly variant: GraphNodeVariant;
}

export type LangGraphNodeModel = Node<LangGraphNodeData, 'langgraph'>;

export function LangGraphNode({ data, selected }: NodeProps<LangGraphNodeModel>) {
  return (
    <div
      className={`langgraph-node langgraph-node-${data.variant}${selected ? ' is-selected' : ''}`}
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
    </div>
  );
}
