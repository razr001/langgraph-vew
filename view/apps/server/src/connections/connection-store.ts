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
  let activeConnection: StoredConnection | undefined;
  return {
    save(connection) {
      activeConnection = connection;
    },
    get(id) {
      return activeConnection?.summary.id === id ? activeConnection : undefined;
    },
  };
}
