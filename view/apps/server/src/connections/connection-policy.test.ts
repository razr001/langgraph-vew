import { describe, expect, it } from 'vitest';

import { validateConnectionTarget } from './connection-policy.js';

describe('validateConnectionTarget', () => {
  it.each([
    ['local', 'http://127.0.0.1:2024'],
    ['local', 'http://localhost:2024/'],
    ['docker', 'http://host.docker.internal:2024'],
    ['remote', 'https://graphs.example.com'],
  ] as const)('accepts an explicit %s target', async (kind, url) => {
    await expect(
      validateConnectionTarget({ kind, url }, () =>
        Promise.resolve(kind === 'remote' ? ['8.8.8.8'] : ['127.0.0.1']),
      ),
    ).resolves.toMatchObject({ ok: true });
  });

  it.each([
    ['remote', 'http://graphs.example.com', ['8.8.8.8'], 'HTTPS_REQUIRED'],
    ['remote', 'https://localhost:2024', ['127.0.0.1'], 'PRIVATE_ADDRESS_BLOCKED'],
    ['remote', 'https://graphs.example.com', ['10.0.0.2'], 'PRIVATE_ADDRESS_BLOCKED'],
    ['local', 'http://example.com:2024', ['8.8.8.8'], 'LOCAL_HOST_REQUIRED'],
  ] as const)('rejects unsafe %s targets', async (kind, url, addresses, code) => {
    await expect(
      validateConnectionTarget({ kind, url }, () => Promise.resolve([...addresses])),
    ).resolves.toEqual({ ok: false, code });
  });

  it('rejects credentials and unsupported protocols in the URL', async () => {
    await expect(
      validateConnectionTarget({ kind: 'remote', url: 'https://user:password@example.com' }, () =>
        Promise.resolve(['8.8.8.8']),
      ),
    ).resolves.toEqual({ ok: false, code: 'URL_CREDENTIALS_FORBIDDEN' });
    await expect(
      validateConnectionTarget({ kind: 'remote', url: 'file:///etc/passwd' }, () =>
        Promise.resolve(['8.8.8.8']),
      ),
    ).resolves.toEqual({ ok: false, code: 'PROTOCOL_NOT_ALLOWED' });
  });

  it('fails closed for DNS errors, empty answers, and mapped loopback addresses', async () => {
    await expect(
      validateConnectionTarget({ kind: 'remote', url: 'https://example.com' }, () =>
        Promise.reject(new Error('DNS failed')),
      ),
    ).resolves.toEqual({ ok: false, code: 'DNS_RESOLUTION_FAILED' });
    await expect(
      validateConnectionTarget({ kind: 'remote', url: 'https://example.com' }, () =>
        Promise.resolve([]),
      ),
    ).resolves.toEqual({ ok: false, code: 'DNS_RESOLUTION_FAILED' });
    await expect(
      validateConnectionTarget({ kind: 'remote', url: 'https://example.com' }, () =>
        Promise.resolve(['::ffff:127.0.0.1']),
      ),
    ).resolves.toEqual({ ok: false, code: 'PRIVATE_ADDRESS_BLOCKED' });
  });
});
