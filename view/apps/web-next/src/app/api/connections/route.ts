import type { ConnectionInput } from '@langgraph-view/api-core';
import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const body = (await request.json()) as ConnectionInput;
  const result = await getServices().connectionService.create(body);
  if (!result.ok) {
    const isUpstream =
      result.error.code === 'UPSTREAM_UNREACHABLE' ||
      result.error.code === 'UPSTREAM_CONTRACT_INVALID';
    return errorResponse(result.error, isUpstream ? 502 : 422);
  }
  return ok(result.value, 201);
}
