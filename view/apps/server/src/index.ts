import type { DebuggerSessionId } from '@langgraph-view/debugger-core';
import type { LangGraphConnectionId } from '@langgraph-view/langgraph-client';

export { buildApp, type AppDependencies } from './app.js';
export {
  createCheckpointService,
  type CheckpointService,
  type CheckpointSummary,
} from './checkpoints/checkpoint-service.js';
export {
  createConnectionService,
  type ConnectionInput,
  type ConnectionService,
  type ConnectionSummary,
  type CreateConnectionResult,
} from './connections/connection-service.js';
export {
  createInMemoryConnectionStore,
  type ConnectionStore,
  type StoredConnection,
} from './connections/connection-store.js';
export { createGraphService, type GraphService } from './graphs/graph-service.js';
export {
  createRunService,
  type CheckpointRunInput,
  type RunErrorCode,
  type RunInput,
  type RunService,
  type StartRunResult,
} from './runs/run-service.js';
export { createThreadService, type ThreadService } from './threads/thread-service.js';
export {
  createFileWorkspaceStore,
  createInMemoryWorkspaceStore,
  type WorkspaceSnapshot,
  type WorkspaceStore,
} from './storage/workspace-store.js';
export { createTelemetry, type Diagnostic, type Telemetry } from './observability/telemetry.js';
export { createEncryptedFileSecretStore, type SecretStore } from './security/secret-store.js';

export interface ServiceContext {
  connectionId: LangGraphConnectionId;
  sessionId?: DebuggerSessionId;
}

export const serviceName = 'langgraph-view-server';
