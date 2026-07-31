import type { CapabilitySet } from '@/lib/langgraph-client';
import * as z from 'zod';

import { parseConnectionAddress } from './connection-address';

const unsupportedReasonSchema = z.enum([
  'REQUIRED_ENDPOINT_MISSING',
  'SEMANTIC_PROBE_REQUIRED',
  'SEMANTIC_PROBE_FAILED',
]);

const capabilitySchema = z.union([
  z.object({
    supported: z.literal(true),
    evidence: z.array(z.string()),
  }),
  z.object({
    supported: z.literal(false),
    reason: unsupportedReasonSchema,
    evidence: z.array(z.string()),
  }),
  z.object({
    supported: z.literal(false),
    reason: unsupportedReasonSchema,
  }),
]);

const connectionResponseSchema = z.object({
  data: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    baseUrl: z.url(),
    capabilities: z.object({
      discovery: capabilitySchema,
      streaming: capabilitySchema,
      interrupt: capabilitySchema,
      stateUpdate: capabilitySchema,
      resume: capabilitySchema,
      replay: capabilitySchema,
      fork: capabilitySchema,
    }),
  }),
});

const errorResponseSchema = z.object({
  error: z.object({
    code: z.enum([
      'CONNECTION_INPUT_INVALID',
      'CONNECTION_TARGET_REJECTED',
      'UPSTREAM_CONTRACT_INVALID',
      'UPSTREAM_UNREACHABLE',
    ]),
  }),
});

export type ConnectionErrorCode =
  | 'CONNECTION_INPUT_INVALID'
  | 'CONNECTION_TARGET_REJECTED'
  | 'UPSTREAM_CONTRACT_INVALID'
  | 'UPSTREAM_UNREACHABLE';

export interface ConnectedServer {
  readonly id: string;
  readonly name: string;
  readonly baseUrl: string;
  readonly capabilities: CapabilitySet;
}

export type ConnectToAddressResult =
  | { readonly ok: true; readonly value: ConnectedServer }
  | { readonly ok: false; readonly code: ConnectionErrorCode };

export type ConnectionRequest = (input: string, init?: RequestInit) => Promise<Response>;

export type CoordinatedConnectionResult =
  | { readonly status: 'completed'; readonly result: ConnectToAddressResult }
  | { readonly status: 'superseded' };

export async function connectToAddress(
  address: string,
  options: {
    readonly request?: ConnectionRequest;
    readonly signal?: AbortSignal;
    readonly clientId?: string;
  } = {},
): Promise<ConnectToAddressResult> {
  const target = parseConnectionAddress(address);
  if (!target.ok) return target;

  const request = options.request ?? fetch;
  let response: Response;
  try {
    response = await request('/api/connections', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(options.clientId ? { 'x-langgraph-view-client-id': options.clientId } : {}),
      },
      body: JSON.stringify(target.value),
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return { ok: false, code: 'UPSTREAM_UNREACHABLE' };
  }

  const payload: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const error = errorResponseSchema.safeParse(payload);
    return {
      ok: false,
      code: error.success ? error.data.error.code : 'UPSTREAM_UNREACHABLE',
    };
  }

  const connection = connectionResponseSchema.safeParse(payload);
  return connection.success
    ? { ok: true, value: connection.data.data }
    : { ok: false, code: 'UPSTREAM_CONTRACT_INVALID' };
}

export function createConnectionRequestCoordinator(
  options: { readonly request?: ConnectionRequest; readonly clientId?: string } = {},
) {
  let activeController: AbortController | undefined;
  let generation = 0;

  return {
    async connect(address: string): Promise<CoordinatedConnectionResult> {
      activeController?.abort();
      activeController = new AbortController();
      const currentGeneration = ++generation;

      try {
        const result = await connectToAddress(address, {
          ...(options.request ? { request: options.request } : {}),
          ...(options.clientId ? { clientId: options.clientId } : {}),
          signal: activeController.signal,
        });
        return currentGeneration === generation
          ? { status: 'completed', result }
          : { status: 'superseded' };
      } catch (error) {
        if (
          currentGeneration !== generation ||
          (error instanceof DOMException && error.name === 'AbortError')
        ) {
          return { status: 'superseded' };
        }
        throw error;
      }
    },
    dispose() {
      generation += 1;
      activeController?.abort();
      activeController = undefined;
    },
  };
}
