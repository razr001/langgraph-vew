import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, ok, statusFor } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const THREAD_QUERY_INVALID = { code: 'THREAD_QUERY_INVALID', recoverable: true };

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ connectionId: string }> },
) {
  const { connectionId } = await params;
  const graphId = request.nextUrl.searchParams.get('graphId');
  if (!graphId) return errorResponse(THREAD_QUERY_INVALID, 422);
  const result = await getServices().threadService.list(connectionId, graphId);
  return result.ok
    ? ok(result.value)
    : errorResponse(result.error, statusFor(result.error.code, { CONNECTION_NOT_FOUND: 404 }));
}
