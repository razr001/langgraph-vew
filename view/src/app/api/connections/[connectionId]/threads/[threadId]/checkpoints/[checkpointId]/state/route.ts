import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, ok, statusFor } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface CheckpointStateBody {
  readonly values?: unknown;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ checkpointId: string; connectionId: string; threadId: string }> },
) {
  const { connectionId, threadId, checkpointId } = await params;
  const body = (await request.json()) as CheckpointStateBody;
  const result = await getServices().checkpointService.update(
    connectionId,
    threadId,
    checkpointId,
    body.values,
  );
  if (!result.ok) {
    return errorResponse(
      result.error,
      statusFor(result.error.code, {
        CONNECTION_NOT_FOUND: 404,
        CAPABILITY_NOT_SUPPORTED: 409,
        STATE_INPUT_INVALID: 422,
      }),
    );
  }
  return ok(result.value);
}
