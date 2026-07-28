import { describe, expect, it } from 'vitest';

import type { LangGraphAdapter } from './adapter.js';

describe('LangGraphAdapter contract', () => {
  it('supports a transport-independent fixture implementation', async () => {
    const adapter: LangGraphAdapter = {
      inspect() {
        return Promise.resolve({
          runtime: {
            serverVersion: 'fixture',
            hostKind: 'self-hosted',
            flags: {},
          },
          capabilities: {
            discovery: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
            streaming: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
            interrupt: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
            stateUpdate: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
            resume: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
            replay: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
            fork: { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' },
          },
        });
      },
      listAssistants() {
        return Promise.resolve([]);
      },
      getGraphTopology() {
        return Promise.resolve({ nodes: [], edges: [] });
      },
      getGraphSchema() {
        return Promise.resolve({ graphId: 'fixture', state: {} });
      },
      getThreadState() {
        return Promise.resolve({
          values: {},
          nextNodeIds: [],
          tasks: [],
          checkpoint: {},
          metadata: {},
          createdAt: '2026-07-29T00:00:00Z',
          interrupts: [],
        });
      },
    };

    await expect(adapter.inspect()).resolves.toMatchObject({
      runtime: { serverVersion: 'fixture' },
      capabilities: { discovery: { supported: false } },
    });
    await expect(adapter.listAssistants()).resolves.toEqual([]);
    await expect(adapter.getGraphTopology('assistant')).resolves.toEqual({
      nodes: [],
      edges: [],
    });
    await expect(adapter.getGraphSchema('assistant')).resolves.toMatchObject({
      graphId: 'fixture',
    });
    await expect(adapter.getThreadState('thread')).resolves.toMatchObject({
      nextNodeIds: [],
    });
  });
});
