import type { ConnectionInput, ConnectionSummary } from './connection-service.js';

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
