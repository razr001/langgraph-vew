import { describe, expect, it } from 'vitest';

import { getLangGraphCliCapabilities, negotiateCapabilities } from './capabilities.js';

const fullOperations = {
  '/assistants/search': ['POST'],
  '/assistants/{assistant_id}/graph': ['GET'],
  '/assistants/{assistant_id}/schemas': ['GET'],
  '/threads/{thread_id}/state': ['GET', 'POST'],
  '/threads/{thread_id}/history': ['GET', 'POST'],
  '/threads/{thread_id}/runs/stream': ['POST'],
  '/threads/{thread_id}/commands': ['POST'],
  '/threads/{thread_id}/copy': ['POST'],
};

describe('capability negotiation', () => {
  it('enables capabilities only when endpoint and semantic evidence agree', () => {
    const capabilities = negotiateCapabilities({
      operations: fullOperations,
      semantics: {
        interrupt: true,
        resume: true,
        replay: true,
        fork: true,
      },
    });

    expect(
      Object.fromEntries(
        Object.entries(capabilities).map(([name, capability]) => [name, capability.supported]),
      ),
    ).toEqual({
      discovery: true,
      streaming: true,
      interrupt: true,
      stateUpdate: true,
      resume: true,
      replay: true,
      fork: true,
    });
  });

  it('does not infer destructive semantics from endpoint presence alone', () => {
    const capabilities = negotiateCapabilities({
      operations: fullOperations,
      semantics: {},
    });

    expect(capabilities.discovery.supported).toBe(true);
    expect(capabilities.streaming.supported).toBe(true);
    expect(capabilities.stateUpdate.supported).toBe(true);
    expect(capabilities.interrupt).toMatchObject({
      supported: false,
      reason: 'SEMANTIC_PROBE_REQUIRED',
    });
    expect(capabilities.resume.supported).toBe(false);
    expect(capabilities.replay.supported).toBe(false);
    expect(capabilities.fork.supported).toBe(false);
  });

  it('supports interrupt and resume through the standard run stream endpoint', () => {
    const { ['/threads/{thread_id}/commands']: _commands, ...standardOperations } = fullOperations;
    void _commands;

    const capabilities = negotiateCapabilities({
      operations: standardOperations,
      semantics: {
        interrupt: true,
        resume: true,
        replay: true,
        fork: true,
      },
    });

    expect(capabilities.interrupt).toMatchObject({ supported: true });
    expect(capabilities.resume).toMatchObject({ supported: true });
  });

  it('reports missing endpoint evidence for a limited server', () => {
    const capabilities = negotiateCapabilities({
      operations: {
        '/info': ['GET'],
        '/assistants/search': ['POST'],
      },
      semantics: {},
    });

    expect(capabilities.discovery).toMatchObject({
      supported: false,
      reason: 'REQUIRED_ENDPOINT_MISSING',
    });
    expect(capabilities.streaming.supported).toBe(false);
  });

  it('distinguishes an explicit semantic probe failure', () => {
    const capabilities = negotiateCapabilities({
      operations: fullOperations,
      semantics: {
        interrupt: false,
        resume: false,
        replay: false,
        fork: false,
      },
    });

    expect(capabilities.interrupt).toMatchObject({
      supported: false,
      reason: 'SEMANTIC_PROBE_FAILED',
    });
    expect(capabilities.fork).toMatchObject({
      supported: false,
      reason: 'SEMANTIC_PROBE_FAILED',
    });
  });

  it('provides the standard LangGraph CLI compatibility profile', () => {
    expect(
      Object.values(getLangGraphCliCapabilities()).every((capability) => capability.supported),
    ).toBe(true);
  });
});
