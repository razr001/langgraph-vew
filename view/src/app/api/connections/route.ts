import type { ConnectionInput } from '@/lib/server';
import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CLIENT_ID_HEADER = 'x-langgraph-view-client-id';
const clientIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export async function POST(request: NextRequest) {
  const clientId = request.headers.get(CLIENT_ID_HEADER);
  if (!clientId || !clientIdPattern.test(clientId)) {
    return errorResponse({ code: 'CONNECTION_INPUT_INVALID', recoverable: true }, 422);
  }
  const body = (await request.json()) as ConnectionInput;
  const result = await getServices().connectionService.create(body, clientId);
  if (!result.ok) {
    const isUpstream =
      result.error.code === 'UPSTREAM_UNREACHABLE' ||
      result.error.code === 'UPSTREAM_CONTRACT_INVALID';
    return errorResponse(result.error, isUpstream ? 502 : 422);
  }
  return ok(result.value, 201);
}
