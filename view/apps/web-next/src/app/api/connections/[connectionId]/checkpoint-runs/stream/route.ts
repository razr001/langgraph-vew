import type { CheckpointResumeInput } from '@langgraph-view/api-core';
import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, statusFor } from '@/lib/server/http';
import { relayStream } from '@/lib/server/stream';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ connectionId: string }> },
) {
  const { connectionId } = await params;
  const body = (await request.json()) as CheckpointResumeInput;
  const services = getServices();
  const result = await services.runService.fromCheckpoint(connectionId, body);
  if (!result.ok) {
    return errorResponse(
      result.error,
      statusFor(result.error.code, { CONNECTION_NOT_FOUND: 404, RUN_INPUT_INVALID: 422 }),
    );
  }
  return relayStream(request, result.value, services.telemetry);
}
