'use client';

import { applyNodeChanges, Background, Controls, MiniMap, ReactFlow } from '@xyflow/react';
import { useEffect, useState } from 'react';

import type { Edge, Node } from '@xyflow/react';
import { LangGraphNode } from './langgraph-node';

const fitViewNodeLimit = 200;
const minimapNodeLimit = 500;
const nodeTypes = { langgraph: LangGraphNode };

export function GraphCanvas({
  edges,
  nodes,
  onNodeSelect,
  onLayoutChange,
}: {
  readonly edges: readonly Edge[];
  readonly nodes: readonly Node[];
  readonly onNodeSelect?: ((nodeId: string) => void) | undefined;
  readonly onLayoutChange?: (
    layout: Readonly<Record<string, { readonly x: number; readonly y: number }>>,
  ) => void;
}) {
  const [visibleNodes, setVisibleNodes] = useState([...nodes]);
  useEffect(() => {
    setVisibleNodes([...nodes]);
  }, [nodes]);
  return (
    <div className="size-full" data-node-count={nodes.length}>
      <ReactFlow
        edges={[...edges]}
        fitView={nodes.length <= fitViewNodeLimit}
        fitViewOptions={{ padding: 0.25 }}
        nodes={visibleNodes}
        nodesConnectable={false}
        nodeTypes={nodeTypes}
        onlyRenderVisibleElements
        onNodeDragStop={() => {
          onLayoutChange?.(
            Object.fromEntries(
              visibleNodes.map((node) => [node.id, { x: node.position.x, y: node.position.y }]),
            ),
          );
        }}
        onNodesChange={(changes) => {
          setVisibleNodes((current) => applyNodeChanges(changes, current));
        }}
        onNodeClick={(_event, node) => {
          onNodeSelect?.(node.id);
        }}
      >
        <Background color="var(--graph-grid-dot)" gap={28} size={1} />
        <Controls />
        {nodes.length <= minimapNodeLimit ? (
          <MiniMap className="hidden 2xl:block" pannable zoomable />
        ) : null}
      </ReactFlow>
    </div>
  );
}
