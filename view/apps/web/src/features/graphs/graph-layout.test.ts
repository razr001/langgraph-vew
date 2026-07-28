import { describe, expect, it } from 'vitest';

import { highlightGraphNodes, layoutGraph } from './graph-layout.js';

describe('layoutGraph', () => {
  it('creates connected React Flow nodes and deterministic edges', () => {
    const result = layoutGraph({
      nodes: [{ id: '__start__' }, { id: 'agent' }, { id: '__end__' }],
      edges: [
        { source: '__start__', target: 'agent', isConditional: false },
        { source: 'agent', target: '__end__', isConditional: true },
      ],
    });

    expect(result.nodes).toMatchObject([
      { id: '__start__', position: { x: 0, y: 0 } },
      { id: 'agent', position: { x: 0, y: 120 } },
      { id: '__end__', position: { x: 0, y: 240 } },
    ]);
    expect(result.edges).toMatchObject([
      { id: '__start__-agent-0', source: '__start__', target: 'agent' },
      {
        id: 'agent-__end__-1',
        source: 'agent',
        target: '__end__',
        animated: true,
      },
    ]);
  });

  it('assigns distinct positions when the graph contains a cycle', () => {
    const result = layoutGraph({
      nodes: [{ id: 'route' }, { id: 'review' }, { id: 'retry' }, { id: 'finish' }],
      edges: [
        { source: 'route', target: 'review', isConditional: false },
        { source: 'review', target: 'retry', isConditional: false },
        { source: 'retry', target: 'route', isConditional: true },
        { source: 'review', target: 'finish', isConditional: false },
      ],
    });

    const positions = result.nodes.map(
      (node) => `${String(node.position.x)},${String(node.position.y)}`,
    );

    expect(new Set(positions).size).toBe(result.nodes.length);
    expect(result.nodes.every((node) => Number.isFinite(node.position.x))).toBe(true);
    expect(result.nodes.every((node) => Number.isFinite(node.position.y))).toBe(true);
  });

  it('lays out a 1,000-node graph within the interaction budget', () => {
    const nodes = Array.from({ length: 1_000 }, (_, index) => ({ id: `node-${String(index)}` }));
    const edges = nodes.slice(1).map((node, index) => ({
      source: nodes[index]?.id ?? '',
      target: node.id,
      isConditional: false,
    }));
    const startedAt = performance.now();
    const result = layoutGraph({ nodes, edges });
    expect(result.nodes).toHaveLength(1_000);
    expect(performance.now() - startedAt).toBeLessThan(100);
  });

  it('marks matching nodes without changing the graph topology', () => {
    const nodes = layoutGraph({
      nodes: [{ id: 'classify_intent' }, { id: 'generate_response' }],
      edges: [],
    }).nodes;

    const result = highlightGraphNodes(nodes, 'CLASSIFY');

    expect(result.map((node) => [node.id, node.className])).toEqual([
      ['classify_intent', 'graph-node-match'],
      ['generate_response', 'graph-node-dimmed'],
    ]);
  });
});
