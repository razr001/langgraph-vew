import { afterEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../apps/server/src/app.js';

describe('platform integration', () => {
  const apps: ReturnType<typeof buildApp>[] = [];
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it('exposes hardened health and versioned workspace boundaries', async () => {
    const app = buildApp();
    apps.push(app);
    const health = await app.inject({ method: 'GET', url: '/api/health' });
    expect(health.statusCode).toBe(200);
    expect(health.headers['x-content-type-options']).toBe('nosniff');

    const workspace = await app.inject({ method: 'GET', url: '/api/workspace' });
    expect(workspace.json()).toEqual({
      data: { version: 2, graphLayouts: {}, graphBreakpoints: {}, preferences: {} },
    });
  });

  it('rejects oversized and malformed workspace payloads', async () => {
    const app = buildApp();
    apps.push(app);
    const malformed = await app.inject({
      method: 'PUT',
      url: '/api/workspace',
      payload: {
        connections: [{ credential: 'secret' }],
        graphLayouts: {},
        preferences: {},
      },
    });
    expect(malformed.statusCode).toBe(422);

    const oversized = await app.inject({
      method: 'POST',
      url: '/api/connections',
      payload: { name: 'x'.repeat(20_000) },
    });
    expect(oversized.statusCode).toBe(413);
  });
});
