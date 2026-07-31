import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, ok, statusFor } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ connectionId: string; assistantId: string }> },
) {
  const { connectionId, assistantId } = await params;
  const result = await getServices().graphService.getTopology(connectionId, assistantId);
  return result.ok
    ? ok(result.value)
    : errorResponse(result.error, statusFor(result.error.code, { CONNECTION_NOT_FOUND: 404 }));
}
