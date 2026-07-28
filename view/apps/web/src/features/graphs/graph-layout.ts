import type { Edge, MarkerType, Node } from '@xyflow/react';

export interface GraphTopologyDto {
  readonly nodes: readonly {
    readonly id: string;
    readonly name?: string | undefined;
    readonly type?: string | undefined;
  }[];
  readonly edges: readonly {
    readonly source: string;
    readonly target: string;
    readonly isConditional: boolean;
  }[];
}

export function layoutGraph(topology: GraphTopologyDto): {
  readonly nodes: readonly Node[];
  readonly edges: readonly Edge[];
} {
  const incoming = new Map(topology.nodes.map((node) => [node.id, 0]));
  const outgoing = new Map<string, string[]>();
  for (const edge of topology.edges) {
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
    const targets = outgoing.get(edge.source);
    if (targets) targets.push(edge.target);
    else outgoing.set(edge.source, [edge.target]);
  }

  const levels = new Map<string, number>();
  const queue = topology.nodes.filter((node) => incoming.get(node.id) === 0).map((node) => node.id);
  for (const id of queue) levels.set(id, 0);
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id) continue;
    const level = levels.get(id) ?? 0;
    for (const target of outgoing.get(id) ?? []) {
      levels.set(target, Math.max(levels.get(target) ?? 0, level + 1));
      incoming.set(target, (incoming.get(target) ?? 1) - 1);
      if (incoming.get(target) === 0) queue.push(target);
    }
  }

  let highestLevel = -1;
  for (const level of levels.values()) highestLevel = Math.max(highestLevel, level);

  const unresolvedNodes = topology.nodes.filter((node) => !levels.has(node.id));
  const fallbackNodesPerLevel = Math.max(1, Math.ceil(Math.sqrt(unresolvedNodes.length)));
  unresolvedNodes.forEach((node, index) => {
    levels.set(node.id, highestLevel + 1 + Math.floor(index / fallbackNodesPerLevel));
  });

  const byLevel = new Map<number, string[]>();
  for (const node of topology.nodes) {
    const level = levels.get(node.id) ?? 0;
    const peers = byLevel.get(level);
    if (peers) peers.push(node.id);
    else byLevel.set(level, [node.id]);
  }
  const indexes = new Map<string, number>();
  for (const peers of byLevel.values()) {
    peers.forEach((id, index) => indexes.set(id, index));
  }

  return {
    nodes: topology.nodes.map((node) => {
      const level = levels.get(node.id) ?? 0;
      const peers = byLevel.get(level) ?? [node.id];
      const index = indexes.get(node.id) ?? 0;
      return {
        id: node.id,
        data: { label: node.name ?? node.id },
        position: { x: (index - (peers.length - 1) / 2) * 240, y: level * 120 },
      };
    }),
    edges: topology.edges.map((edge, index) => ({
      id: `${edge.source}-${edge.target}-${String(index)}`,
      source: edge.source,
      target: edge.target,
      animated: edge.isConditional,
      markerEnd: { type: 'arrowclosed' as MarkerType },
    })),
  };
}

export function highlightGraphNodes(nodes: readonly Node[], query: string): readonly Node[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return nodes;

  return nodes.map((node) => {
    const label =
      typeof node.data.label === 'string' ? node.data.label.toLocaleLowerCase() : node.id;
    return {
      ...node,
      className: label.includes(normalizedQuery) ? 'graph-node-match' : 'graph-node-dimmed',
    };
  });
}
