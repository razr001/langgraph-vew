import type { Edge, MarkerType, Node } from '@xyflow/react';

export type GraphNodeVariant = 'agent' | 'terminal' | 'tool';
type SourceHandle = 'source-bottom' | 'source-left' | 'source-right';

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

function sourceHandleForEdge({
  hasReverseEdge,
  isBackEdge,
  sourceX,
  targetX,
}: {
  readonly hasReverseEdge: boolean;
  readonly isBackEdge: boolean;
  readonly sourceX: number;
  readonly targetX: number;
}): SourceHandle {
  if (isBackEdge) return targetX <= sourceX ? 'source-left' : 'source-right';
  if (hasReverseEdge) return targetX >= sourceX ? 'source-right' : 'source-left';
  return 'source-bottom';
}

export function layoutGraph(topology: GraphTopologyDto): {
  readonly nodes: readonly Node[];
  readonly edges: readonly Edge[];
} {
  const nodeIds = new Set(topology.nodes.map((node) => node.id));
  const nodesById = new Map(topology.nodes.map((node) => [node.id, node]));
  const outgoing = new Map<string, string[]>();
  for (const edge of topology.edges) {
    const targets = outgoing.get(edge.source);
    if (targets) targets.push(edge.target);
    else outgoing.set(edge.source, [edge.target]);
  }

  const backEdges = new Set<string>();
  const visiting = new Set<string>();
  const visited = new Set<string>();
  function findBackEdges(nodeId: string) {
    visiting.add(nodeId);
    for (const target of outgoing.get(nodeId) ?? []) {
      if (!nodeIds.has(target)) continue;
      if (visiting.has(target)) {
        backEdges.add(`${nodeId}\u0000${target}`);
      } else if (!visited.has(target)) {
        findBackEdges(target);
      }
    }
    visiting.delete(nodeId);
    visited.add(nodeId);
  }
  for (const node of topology.nodes) {
    if (!visited.has(node.id)) findBackEdges(node.id);
  }

  const incoming = new Map(topology.nodes.map((node) => [node.id, 0]));
  for (const edge of topology.edges) {
    if (!backEdges.has(`${edge.source}\u0000${edge.target}`)) {
      incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
    }
  }
  const levels = new Map<string, number>();
  const queue = topology.nodes.filter((node) => incoming.get(node.id) === 0).map((node) => node.id);
  for (const id of queue) levels.set(id, 0);
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id) continue;
    const level = levels.get(id) ?? 0;
    for (const target of outgoing.get(id) ?? []) {
      if (backEdges.has(`${id}\u0000${target}`)) continue;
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
  const positionX = (nodeId: string) => {
    const level = levels.get(nodeId) ?? 0;
    const peers = byLevel.get(level) ?? [nodeId];
    const index = indexes.get(nodeId) ?? 0;
    return (index - (peers.length - 1) / 2) * 240;
  };
  const edgePairs = new Set(topology.edges.map((edge) => `${edge.source}\u0000${edge.target}`));

  return {
    nodes: topology.nodes.map((node) => {
      const level = levels.get(node.id) ?? 0;
      const label = node.name ?? node.id;
      return {
        id: node.id,
        type: 'langgraph',
        data: { label, variant: graphNodeVariant(node.id, label, node.type) },
        position: { x: positionX(node.id), y: level * 120 },
      };
    }),
    edges: topology.edges.map((edge, index) => {
      const isBackEdge = backEdges.has(`${edge.source}\u0000${edge.target}`);
      const hasReverseEdge = edgePairs.has(`${edge.target}\u0000${edge.source}`);
      const sourceX = positionX(edge.source);
      const targetX = positionX(edge.target);
      const source = nodesById.get(edge.source);
      const sourceVariant = source
        ? graphNodeVariant(source.id, source.name ?? source.id, source.type)
        : 'agent';
      const edgeVariant = edge.isConditional
        ? 'conditional'
        : sourceVariant === 'tool'
          ? 'tool'
          : 'default';
      return {
        id: `${edge.source}-${edge.target}-${String(index)}`,
        source: edge.source,
        target: edge.target,
        animated: edge.isConditional,
        className: `graph-edge-${edgeVariant}`,
        sourceHandle: sourceHandleForEdge({
          hasReverseEdge,
          isBackEdge,
          sourceX,
          targetX,
        }),
        targetHandle: isBackEdge ? 'target-bottom' : 'target-top',
        markerEnd: {
          type: 'arrowclosed' as MarkerType,
          color: `var(--graph-edge-${edgeVariant})`,
        },
      };
    }),
  };
}

export function graphNodeVariant(
  id: string,
  label: string,
  type: string | undefined,
): GraphNodeVariant {
  if (id === '__start__' || id === '__end__') return 'terminal';
  const nodeDescriptor = `${id} ${label} ${type ?? ''}`.toLocaleLowerCase();
  return /(?:^|[^a-z0-9])tools?(?:[^a-z0-9]|$)/u.test(nodeDescriptor) ? 'tool' : 'agent';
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
