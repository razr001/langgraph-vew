import type { ConnectionInput, ConnectionSummary } from './connection-service';

export interface StoredConnection {
  readonly summary: ConnectionSummary;
  readonly credential?: string | undefined;
  readonly source: Pick<ConnectionInput, 'kind' | 'url'>;
}

export interface ConnectionStore {
  save(connection: StoredConnection, clientId: string): void;
  get(id: string): StoredConnection | undefined;
  getClientId(id: string): string | undefined;
}

export function createInMemoryConnectionStore(): ConnectionStore {
  const byConnectionId = new Map<string, StoredConnection>();
  const connectionIdByClient = new Map<string, string>();
  const clientIdByConnectionId = new Map<string, string>();
  return {
    save(connection, clientId) {
      const connectionId = connection.summary.id;
      const previousConnectionId = connectionIdByClient.get(clientId);
      if (previousConnectionId !== undefined && previousConnectionId !== connectionId) {
        byConnectionId.delete(previousConnectionId);
        clientIdByConnectionId.delete(previousConnectionId);
      }
      byConnectionId.set(connectionId, connection);
      connectionIdByClient.set(clientId, connectionId);
      clientIdByConnectionId.set(connectionId, clientId);
    },
    get(id) {
      return byConnectionId.get(id);
    },
    getClientId(id) {
      return clientIdByConnectionId.get(id);
    },
  };
}
