import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, ok, statusFor } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ connectionId: string; threadId: string }> },
) {
  const { connectionId, threadId } = await params;
  const result = await getServices().threadService.getState(connectionId, threadId);
  return result.ok
    ? ok(result.value)
    : errorResponse(result.error, statusFor(result.error.code, { CONNECTION_NOT_FOUND: 404 }));
}
