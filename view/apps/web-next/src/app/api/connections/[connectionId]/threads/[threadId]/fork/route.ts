import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, ok, statusFor } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ connectionId: string; threadId: string }> },
) {
  const { connectionId, threadId } = await params;
  const result = await getServices().checkpointService.fork(connectionId, threadId);
  if (!result.ok) {
    return errorResponse(
      result.error,
      statusFor(result.error.code, {
        CONNECTION_NOT_FOUND: 404,
        CAPABILITY_NOT_SUPPORTED: 409,
      }),
    );
  }
  return ok(result.value, 201);
}
