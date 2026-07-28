import {
  negotiateCapabilities,
  parseRuntimeInfo,
  type CapabilitySet,
  type RuntimeInfo,
} from '@langgraph-view/langgraph-client';
import * as z from 'zod';

import {
  validateConnectionTarget,
  type ConnectionKind,
  type HostResolver,
} from './connection-policy.js';
import type { ConnectionStore } from './connection-store.js';

const connectionInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(['local', 'docker', 'remote']),
  url: z.string().max(2048),
  apiKey: z.string().max(4096).optional(),
});

const openApiSchema = z.object({
  paths: z.record(z.string(), z.record(z.string(), z.unknown())),
});

export interface ConnectionInput {
  readonly name: string;
  readonly kind: ConnectionKind;
  readonly url: string;
  readonly apiKey?: string;
}

export interface ConnectionSummary {
  readonly id: string;
  readonly name: string;
  readonly kind: ConnectionKind;
  readonly baseUrl: string;
  readonly runtime: RuntimeInfo;
  readonly capabilities: CapabilitySet;
}

export type ConnectionErrorCode =
  | 'CONNECTION_INPUT_INVALID'
  | 'CONNECTION_TARGET_REJECTED'
  | 'UPSTREAM_CONTRACT_INVALID'
  | 'UPSTREAM_UNREACHABLE';

export type CreateConnectionResult =
  | { readonly ok: true; readonly value: ConnectionSummary }
  | {
      readonly ok: false;
      readonly error: {
        readonly code: ConnectionErrorCode;
        readonly recoverable: true;
        readonly reason?: string;
      };
    };

interface ConnectionServiceDependencies {
  readonly resolveHost: HostResolver;
  readonly requestJson: (
    url: string,
    init: {
      readonly authorization?: string | undefined;
      readonly method?: 'GET' | 'POST';
      readonly body?: unknown;
    },
  ) => Promise<unknown>;
  readonly createId: () => string;
  readonly connectionStore: ConnectionStore;
}

function extractOperations(
  paths: Record<string, Record<string, unknown>>,
): Record<string, readonly string[]> {
  return Object.fromEntries(
    Object.entries(paths).map(([path, operations]) => [
      path,
      Object.keys(operations).map((method) => method.toUpperCase()),
    ]),
  );
}

export function createConnectionService(dependencies: ConnectionServiceDependencies) {
  return {
    async create(input: ConnectionInput): Promise<CreateConnectionResult> {
      const parsedInput = connectionInputSchema.safeParse(input);
      if (!parsedInput.success) {
        return {
          ok: false,
          error: { code: 'CONNECTION_INPUT_INVALID', recoverable: true },
        };
      }

      const target = await validateConnectionTarget(parsedInput.data, dependencies.resolveHost);
      if (!target.ok) {
        return {
          ok: false,
          error: {
            code: 'CONNECTION_TARGET_REJECTED',
            recoverable: true,
            reason: target.code,
          },
        };
      }

      const authorization = parsedInput.data.apiKey
        ? `Bearer ${parsedInput.data.apiKey}`
        : undefined;
      const baseUrl = target.url.href.replace(/\/$/u, '');
      try {
        const [runtimePayload, openApiPayload] = await Promise.all([
          dependencies.requestJson(`${baseUrl}/info`, { authorization }),
          dependencies.requestJson(`${baseUrl}/openapi.json`, { authorization }),
        ]);
        const runtime = parseRuntimeInfo(runtimePayload);
        const openApi = openApiSchema.safeParse(openApiPayload);
        if (!runtime.ok || !openApi.success) {
          return {
            ok: false,
            error: { code: 'UPSTREAM_CONTRACT_INVALID', recoverable: true },
          };
        }

        const operations = extractOperations(openApi.data.paths);
        const has = (method: string, path: string) => operations[path]?.includes(method) ?? false;
        const summary: ConnectionSummary = {
          id: dependencies.createId(),
          name: parsedInput.data.name,
          kind: parsedInput.data.kind,
          baseUrl,
          runtime: runtime.value,
          capabilities: negotiateCapabilities({
            operations,
            semantics: {
              fork: has('POST', '/threads/{thread_id}/copy'),
              interrupt: has('POST', '/threads/{thread_id}/commands'),
              replay:
                has('GET', '/threads/{thread_id}/history') &&
                has('POST', '/threads/{thread_id}/runs/stream'),
              resume: has('POST', '/threads/{thread_id}/commands'),
            },
          }),
        };
        dependencies.connectionStore.save({
          summary,
          credential: parsedInput.data.apiKey,
          source: { kind: parsedInput.data.kind, url: baseUrl },
        });
        return {
          ok: true,
          value: summary,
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

export type ConnectionService = ReturnType<typeof createConnectionService>;
