import type { ConnectionInput, ConnectionSummary } from './connection-service.js';
import type { WorkspaceStore } from '../storage/workspace-store.js';
import type { SecretStore } from '../security/secret-store.js';

export interface StoredConnection {
  readonly summary: ConnectionSummary;
  readonly credential?: string | undefined;
  readonly source: Pick<ConnectionInput, 'kind' | 'url'>;
}

export interface ConnectionStore {
  save(connection: StoredConnection): void;
  get(id: string): StoredConnection | undefined;
}

export function createInMemoryConnectionStore(): ConnectionStore {
  const connections = new Map<string, StoredConnection>();
  return {
    save(connection) {
      connections.set(connection.summary.id, connection);
    },
    get(id) {
      return connections.get(id);
    },
  };
}

export function createWorkspaceConnectionStore(
  workspaceStore: WorkspaceStore,
  secretStore?: SecretStore,
): ConnectionStore {
  const memory = createInMemoryConnectionStore();
  return {
    get(id) {
      return memory.get(id);
    },
    save(connection) {
      memory.save({
        ...connection,
        credential: connection.credential ?? secretStore?.get(connection.summary.id),
      });
      if (connection.credential) secretStore?.set(connection.summary.id, connection.credential);
      const current = workspaceStore.read();
      workspaceStore.update({
        ...current,
        connections: [
          ...current.connections.filter((candidate) => candidate.id !== connection.summary.id),
          {
            id: connection.summary.id,
            kind: connection.summary.kind,
            name: connection.summary.name,
            url: connection.summary.baseUrl,
          },
        ],
      });
    },
  };
}
