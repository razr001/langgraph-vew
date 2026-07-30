import type { Telemetry } from '@langgraph-view/api-core';
import type { NextRequest } from 'next/server';

export interface UpstreamStream {
  readonly response: Response;
  readonly threadId: string;
}

/**
 * Relays an upstream Server-Sent Events response to the client as a
 * `ReadableStream`. The upstream reader is cancelled when the client
 * disconnects (via `request.signal`) so long-lived runs do not leak. Mirrors the
 * Fastify `relayStream` telemetry events.
 */
export function relayStream(
  request: NextRequest,
  upstream: UpstreamStream,
  telemetry: Telemetry,
): Response {
  const { response, threadId } = upstream;
  telemetry.record('stream.started', { threadId });
  const contentType = response.headers.get('content-type') ?? 'text/event-stream';
  const upstreamBody = response.body;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      if (!upstreamBody) {
        controller.close();
        return;
      }
      const reader = upstreamBody.getReader();
      const abortUpstream = () => {
        void reader.cancel().catch(() => undefined);
      };
      request.signal.addEventListener('abort', abortUpstream);
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          controller.enqueue(value);
        }
        telemetry.record('stream.completed', { threadId });
        controller.close();
      } catch (error) {
        telemetry.record('stream.failed', {
          code: error instanceof Error ? error.name : 'UNKNOWN_STREAM_ERROR',
          threadId,
        });
        controller.error(error instanceof Error ? error : new Error('stream failed'));
      } finally {
        request.signal.removeEventListener('abort', abortUpstream);
      }
    },
    cancel(reason) {
      void upstreamBody?.cancel(reason).catch(() => undefined);
    },
  });

  return new Response(stream, {
    status: response.status,
    headers: {
      'cache-control': 'no-cache, no-transform',
      'content-type': contentType,
      'x-thread-id': threadId,
    },
  });
}
