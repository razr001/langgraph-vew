import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, statusFor } from '@/lib/server/http';
import { relayStream } from '@/lib/server/stream';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ connectionId: string; threadId: string }> },
) {
  const { connectionId, threadId } = await params;
  const body: unknown = await request.json();
  const services = getServices();
  const result = await services.interruptService.resume(connectionId, threadId, body);
  if (!result.ok) {
    return errorResponse(
      result.error,
      statusFor(result.error.code, {
        CONNECTION_NOT_FOUND: 404,
        INTERRUPT_INPUT_INVALID: 422,
        INTERRUPT_STALE: 409,
        INTERRUPT_ALREADY_RESUMED: 409,
        CAPABILITY_NOT_SUPPORTED: 409,
      }),
    );
  }
  return relayStream(request, result.value, services.telemetry);
}
