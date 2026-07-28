import { Background, Controls, MiniMap, ReactFlow } from '@xyflow/react';

import type { Edge, Node } from '@xyflow/react';

export function GraphCanvas({
  edges,
  nodes,
  onNodeSelect,
}: {
  readonly edges: readonly Edge[];
  readonly nodes: readonly Node[];
  readonly onNodeSelect?: ((nodeId: string) => void) | undefined;
}) {
  return (
    <ReactFlow
      edges={[...edges]}
      fitView
      nodes={[...nodes]}
      nodesConnectable={false}
      onNodeClick={(_event, node) => {
        onNodeSelect?.(node.id);
      }}
    >
      <Background />
      <Controls />
      <MiniMap pannable zoomable />
    </ReactFlow>
  );
}
