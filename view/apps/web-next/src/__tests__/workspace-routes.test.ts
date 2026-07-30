import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GET as getDiagnostics } from '@/app/api/diagnostics/route';
import { GET as getHealth } from '@/app/api/health/route';
import { PUT as putBreakpoints } from '@/app/api/workspace/breakpoints/[graphId]/route';
import { PUT as putLayout } from '@/app/api/workspace/layouts/[graphId]/route';
import { PATCH as patchPreferences } from '@/app/api/workspace/preferences/route';
import { GET as getWorkspace, PUT as putWorkspace } from '@/app/api/workspace/route';
import { setServicesForTesting } from '@/lib/server/container';

import { ctx, jsonBody, req } from './helpers';

beforeEach(() => {
  setServicesForTesting({});
});
afterEach(() => {
  setServicesForTesting();
});

describe('health route', () => {
  it('returns ok status without a data wrapper', async () => {
    const response = getHealth();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });
});

describe('diagnostics route', () => {
  it('returns the telemetry snapshot wrapped in data', async () => {
    const response = getDiagnostics();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [] });
  });
});

describe('workspace routes', () => {
  it('returns the default workspace on GET', async () => {
    const response = getWorkspace();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: { version: 2, graphLayouts: {}, graphBreakpoints: {}, preferences: {} },
    });
  });

  it('persists a workspace update and returns the new snapshot', async () => {
    const update = {
      graphLayouts: {},
      graphBreakpoints: {},
      preferences: { theme: 'dark' },
    };
    const response = await putWorkspace(req('/api/workspace', jsonBody(update)));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { preferences: { theme: 'dark' } } });
  });

  it('rejects an invalid workspace update with 422', async () => {
    const response = await putWorkspace(req('/api/workspace', jsonBody({ nope: true })));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: { code: 'WORKSPACE_INPUT_INVALID', recoverable: true },
    });
  });
});

describe('workspace preferences route', () => {
  it('patches preferences and returns the merged map', async () => {
    const response = await patchPreferences(
      req('/api/workspace/preferences', jsonBody({ theme: 'light' })),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { theme: 'light' } });
  });

  it('rejects invalid preferences with 422', async () => {
    const response = await patchPreferences(
      req('/api/workspace/preferences', jsonBody({ theme: 'neon' })),
    );
    expect(response.status).toBe(422);
  });
});

describe('workspace layout route', () => {
  it('stores a graph layout and returns it', async () => {
    const response = await putLayout(
      req('/api/workspace/layouts/agent', jsonBody({ agent: { x: 10, y: 20 } })),
      ctx({ graphId: 'agent' }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { agent: { x: 10, y: 20 } } });
  });
});

describe('workspace breakpoint route', () => {
  it('persists graph breakpoints and returns the stored map', async () => {
    const response = await putBreakpoints(
      req('/api/workspace/breakpoints/agent', jsonBody({ agent: 'both', tools: 'after' })),
      ctx({ graphId: 'agent' }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { agent: 'both', tools: 'after' } });
  });

  it('rejects an invalid breakpoint map with a 422 response', async () => {
    const response = await putBreakpoints(
      req('/api/workspace/breakpoints/agent', jsonBody({ agent: 'sideways' })),
      ctx({ graphId: 'agent' }),
    );
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: { code: 'WORKSPACE_INPUT_INVALID', recoverable: true },
    });
  });
});
