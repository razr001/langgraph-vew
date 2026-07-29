export type CapabilityName =
  'discovery' | 'streaming' | 'interrupt' | 'stateUpdate' | 'resume' | 'replay' | 'fork';

export type CapabilityReason =
  'REQUIRED_ENDPOINT_MISSING' | 'SEMANTIC_PROBE_REQUIRED' | 'SEMANTIC_PROBE_FAILED';

export type Capability =
  | { readonly supported: true; readonly evidence: readonly string[] }
  | {
      readonly supported: false;
      readonly reason: CapabilityReason;
      readonly evidence?: readonly string[];
    };

export type CapabilitySet = Readonly<Record<CapabilityName, Capability>>;

export interface CapabilityProbe {
  readonly operations: Readonly<Record<string, readonly string[]>>;
  readonly semantics: Readonly<
    Partial<Record<'interrupt' | 'resume' | 'replay' | 'fork', boolean>>
  >;
}

const endpoints = {
  discovery: [
    ['POST', '/assistants/search'],
    ['GET', '/assistants/{assistant_id}/graph'],
    ['GET', '/assistants/{assistant_id}/schemas'],
  ],
  streaming: [['POST', '/threads/{thread_id}/runs/stream']],
  interrupt: [['POST', '/threads/{thread_id}/commands']],
  stateUpdate: [['POST', '/threads/{thread_id}/state']],
  resume: [['POST', '/threads/{thread_id}/commands']],
  replay: [
    ['GET', '/threads/{thread_id}/history'],
    ['POST', '/threads/{thread_id}/runs/stream'],
  ],
  fork: [['POST', '/threads/{thread_id}/copy']],
} as const satisfies Record<CapabilityName, readonly (readonly [string, string])[]>;

const langGraphCliOperations = {
  '/assistants/search': ['POST'],
  '/assistants/{assistant_id}/graph': ['GET'],
  '/assistants/{assistant_id}/schemas': ['GET'],
  '/threads/{thread_id}/runs/stream': ['POST'],
  '/threads/{thread_id}/commands': ['POST'],
  '/threads/{thread_id}/state': ['POST'],
  '/threads/{thread_id}/history': ['GET'],
  '/threads/{thread_id}/copy': ['POST'],
} as const satisfies Readonly<Record<string, readonly string[]>>;

function hasOperation(
  operations: CapabilityProbe['operations'],
  method: string,
  path: string,
): boolean {
  return operations[path]?.some((candidate) => candidate.toUpperCase() === method) ?? false;
}

function endpointCapability(
  probe: CapabilityProbe,
  name: CapabilityName,
  semantic?: keyof CapabilityProbe['semantics'],
): Capability {
  const evidence = endpoints[name].map(([method, path]) => `${method} ${path}`);
  if (!endpoints[name].every(([method, path]) => hasOperation(probe.operations, method, path))) {
    return { supported: false, reason: 'REQUIRED_ENDPOINT_MISSING' };
  }

  if (semantic !== undefined) {
    const result = probe.semantics[semantic];
    if (result === undefined) {
      return { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED', evidence };
    }
    if (!result) {
      return { supported: false, reason: 'SEMANTIC_PROBE_FAILED', evidence };
    }
  }

  return { supported: true, evidence };
}

export function negotiateCapabilities(probe: CapabilityProbe): CapabilitySet {
  return {
    discovery: endpointCapability(probe, 'discovery'),
    streaming: endpointCapability(probe, 'streaming'),
    interrupt: endpointCapability(probe, 'interrupt', 'interrupt'),
    stateUpdate: endpointCapability(probe, 'stateUpdate'),
    resume: endpointCapability(probe, 'resume', 'resume'),
    replay: endpointCapability(probe, 'replay', 'replay'),
    fork: endpointCapability(probe, 'fork', 'fork'),
  };
}

export function getLangGraphCliCapabilities(): CapabilitySet {
  return negotiateCapabilities({
    operations: langGraphCliOperations,
    semantics: {
      fork: true,
      interrupt: true,
      replay: true,
      resume: true,
    },
  });
}
