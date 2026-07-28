import { applyNodeChanges, Background, Controls, MiniMap, ReactFlow } from '@xyflow/react';
import { useEffect, useState } from 'react';

import type { Edge, Node } from '@xyflow/react';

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
    <ReactFlow
      edges={[...edges]}
      fitView
      fitViewOptions={{ padding: 0.25 }}
      nodes={visibleNodes}
      nodesConnectable={false}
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
      <Background />
      <Controls />
      <MiniMap className="hidden sm:block" pannable zoomable />
    </ReactFlow>
  );
}
