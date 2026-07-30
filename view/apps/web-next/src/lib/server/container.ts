import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

import {
  createCheckpointService,
  createConnectionService,
  createFileWorkspaceStore,
  createGraphService,
  createInMemoryConnectionStore,
  createInMemoryWorkspaceStore,
  createInterruptService,
  createRunService,
  createTelemetry,
  createThreadService,
  requestJson,
  requestStream,
  resolveHost,
  type CheckpointService,
  type ConnectionService,
  type ConnectionStore,
  type GraphService,
  type InterruptService,
  type RunService,
  type Telemetry,
  type ThreadService,
  type WorkspaceStore,
} from '@langgraph-view/api-core';

export interface Services {
  readonly connectionStore: ConnectionStore;
  readonly workspaceStore: WorkspaceStore;
  readonly telemetry: Telemetry;
  readonly checkpointService: CheckpointService;
  readonly connectionService: ConnectionService;
  readonly graphService: GraphService;
  readonly runService: RunService;
  readonly interruptService: InterruptService;
  readonly threadService: ThreadService;
}

function buildContainer(workspaceStore: WorkspaceStore): Services {
  const connectionStore = createInMemoryConnectionStore();
  const telemetry = createTelemetry();
  return {
    connectionStore,
    workspaceStore,
    telemetry,
    checkpointService: createCheckpointService({ connectionStore, requestJson }),
    connectionService: createConnectionService({
      connectionStore,
      resolveHost,
      requestJson,
      createId: randomUUID,
    }),
    graphService: createGraphService({ connectionStore, requestJson }),
    runService: createRunService({ connectionStore, requestJson, requestStream }),
    interruptService: createInterruptService({
      connectionStore,
      requestJson,
      requestStream,
      telemetry,
    }),
    threadService: createThreadService({ connectionStore, requestJson }),
  };
}

const dataDirectory = process.env.LANGGRAPH_VIEW_DATA_DIR ?? join(process.cwd(), '.data');

let container: Services | undefined;
let testOverride: Services | undefined;

export function getServices(): Services {
  if (testOverride) return testOverride;
  container ??= buildContainer(createFileWorkspaceStore(join(dataDirectory, 'workspace.json')));
  return container;
}

/**
 * Replace the active service container for route-handler contract tests. Pass
 * `undefined` to restore the real lazily-built container. Partial overrides are
 * merged over a fresh in-memory container so every service remains present.
 *
 * @internal
 */
export function setServicesForTesting(services?: Partial<Services>): void {
  testOverride = services
    ? { ...buildContainer(createInMemoryWorkspaceStore()), ...services }
    : undefined;
}
