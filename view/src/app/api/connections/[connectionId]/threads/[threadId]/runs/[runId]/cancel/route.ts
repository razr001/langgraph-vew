import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, ok, statusFor } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ connectionId: string; runId: string; threadId: string }> },
) {
  const { connectionId, threadId, runId } = await params;
  const result = await getServices().runService.cancel(connectionId, threadId, runId);
  return result.ok
    ? ok(null)
    : errorResponse(result.error, statusFor(result.error.code, { CONNECTION_NOT_FOUND: 404 }));
}
