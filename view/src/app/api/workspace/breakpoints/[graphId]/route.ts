import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, ok, WORKSPACE_ERROR } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ graphId: string }> },
) {
  const { graphId } = await params;
  const body: unknown = await request.json();
  const store = getServices().workspaceStore;
  if (!store.setGraphBreakpoints(graphId, body)) return errorResponse(WORKSPACE_ERROR, 422);
  return ok(store.read().graphBreakpoints[graphId]);
}
