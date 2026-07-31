import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, statusFor } from '@/lib/server/http';
import { relayStream } from '@/lib/server/stream';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ connectionId: string; runId: string; threadId: string }> },
) {
  const { connectionId, threadId, runId } = await params;
  const lastEventId = request.nextUrl.searchParams.get('lastEventId') ?? '-1';
  const services = getServices();
  const result = await services.runService.resume(connectionId, threadId, runId, lastEventId);
  if (!result.ok) {
    return errorResponse(result.error, statusFor(result.error.code, { CONNECTION_NOT_FOUND: 404 }));
  }
  services.telemetry.record('stream.reconnected', { runId, threadId });
  return relayStream(request, result.value, services.telemetry);
}
