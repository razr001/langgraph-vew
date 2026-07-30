import { describe, expect, it } from 'vitest';

import { createTelemetry } from './telemetry.js';

describe('telemetry', () => {
  it('records stable redacted diagnostics', () => {
    const telemetry = createTelemetry();
    telemetry.record('request.failed', { apiKey: 'secret', code: 'UPSTREAM_UNREACHABLE' });

    expect(telemetry.snapshot()).toEqual([
      {
        name: 'request.failed',
        attributes: { apiKey: '[REDACTED]', code: 'UPSTREAM_UNREACHABLE' },
      },
    ]);
  });
});
