import { Background, Controls, MiniMap, ReactFlow } from '@xyflow/react';

import type { Edge, Node } from '@xyflow/react';

export function GraphCanvas({
  edges,
  nodes,
}: {
  readonly edges: readonly Edge[];
  readonly nodes: readonly Node[];
}) {
  return (
    <ReactFlow edges={[...edges]} fitView nodes={[...nodes]} nodesConnectable={false}>
      <Background />
      <Controls />
      <MiniMap pannable zoomable />
    </ReactFlow>
  );
}
