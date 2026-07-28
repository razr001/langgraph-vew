import {
  parseAssistant,
  parseGraphSchema,
  parseGraphTopology,
  type Assistant,
  type GraphSchema,
  type GraphTopology,
} from '@langgraph-view/langgraph-client';
import * as z from 'zod';

import type { ConnectionStore, StoredConnection } from '../connections/connection-store.js';
import type { JsonRequester } from '../connections/upstream-transport.js';

type GraphResult<Value> =
  | { readonly ok: true; readonly value: Value }
  | {
      readonly ok: false;
      readonly error: {
        readonly code:
          | 'CONNECTION_NOT_FOUND'
          | 'DISCOVERY_NOT_SUPPORTED'
          | 'UPSTREAM_CONTRACT_INVALID'
          | 'UPSTREAM_UNREACHABLE';
        readonly recoverable: true;
      };
    };

interface GraphServiceDependencies {
  readonly connectionStore: ConnectionStore;
  readonly requestJson: JsonRequester;
}

function authorization(connection: StoredConnection): string | undefined {
  return connection.credential ? `Bearer ${connection.credential}` : undefined;
}

export function createGraphService(dependencies: GraphServiceDependencies) {
  function connection(id: string): GraphResult<StoredConnection> {
    const stored = dependencies.connectionStore.get(id);
    if (!stored) {
      return {
        ok: false,
        error: { code: 'CONNECTION_NOT_FOUND', recoverable: true },
      };
    }
    if (!stored.summary.capabilities.discovery.supported) {
      return {
        ok: false,
        error: { code: 'DISCOVERY_NOT_SUPPORTED', recoverable: true },
      };
    }
    return { ok: true, value: stored };
  }

  return {
    async list(connectionId: string): Promise<GraphResult<readonly Assistant[]>> {
      const stored = connection(connectionId);
      if (!stored.ok) return stored;
      try {
        const payload = await dependencies.requestJson(
          `${stored.value.summary.baseUrl}/assistants/search`,
          {
            authorization: authorization(stored.value),
            method: 'POST',
            body: { limit: 100, offset: 0 },
          },
        );
        const array = z.array(z.unknown()).safeParse(payload);
        if (!array.success) {
          return {
            ok: false,
            error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
          };
        }
        const assistants = array.data.map(parseAssistant);
        if (assistants.some((result) => !result.ok)) {
          return {
            ok: false,
            error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
          };
        }
        return {
          ok: true,
          value: assistants.flatMap((result) => (result.ok ? [result.value] : [])),
        };
      } catch {
        return {
          ok: false,
          error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
        };
      }
    },

    async getTopology(
      connectionId: string,
      assistantId: string,
    ): Promise<GraphResult<GraphTopology>> {
      const stored = connection(connectionId);
      if (!stored.ok) return stored;
      try {
        const payload = await dependencies.requestJson(
          `${stored.value.summary.baseUrl}/assistants/${encodeURIComponent(assistantId)}/graph?xray=true`,
          { authorization: authorization(stored.value) },
        );
        const graph = parseGraphTopology(payload);
        return graph.ok
          ? graph
          : {
              ok: false,
              error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
            };
      } catch {
        return {
          ok: false,
          error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
        };
      }
    },

    async getSchema(connectionId: string, assistantId: string): Promise<GraphResult<GraphSchema>> {
      const stored = connection(connectionId);
      if (!stored.ok) return stored;
      try {
        const payload = await dependencies.requestJson(
          `${stored.value.summary.baseUrl}/assistants/${encodeURIComponent(assistantId)}/schemas`,
          { authorization: authorization(stored.value) },
        );
        const schema = parseGraphSchema(payload);
        return schema.ok
          ? schema
          : {
              ok: false,
              error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
            };
      } catch {
        return {
          ok: false,
          error: { code: 'UPSTREAM_UNREACHABLE', recoverable: true },
        };
      }
    },
  };
}

export type GraphService = ReturnType<typeof createGraphService>;
