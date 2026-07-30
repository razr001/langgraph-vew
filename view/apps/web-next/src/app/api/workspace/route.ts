import { parseWorkspaceUpdate } from '@langgraph-view/api-core';
import type { NextRequest } from 'next/server';

import { getServices } from '@/lib/server/container';
import { errorResponse, ok, WORKSPACE_ERROR } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  return ok(getServices().workspaceStore.read());
}

export async function PUT(request: NextRequest) {
  const body: unknown = await request.json();
  const update = parseWorkspaceUpdate(body);
  if (!update) return errorResponse(WORKSPACE_ERROR, 422);
  const store = getServices().workspaceStore;
  store.update(update);
  return ok(store.read());
}
