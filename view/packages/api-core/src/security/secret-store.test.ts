import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createEncryptedFileSecretStore } from './secret-store.js';

describe('encrypted secret store', () => {
  it('round-trips credentials without writing plaintext', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'langgraph-view-secrets-')), 'secrets.json');
    const key = randomBytes(32);
    createEncryptedFileSecretStore(path, key).set('connection-1', 'super-secret-token');

    expect(readFileSync(path, 'utf8')).not.toContain('super-secret-token');
    expect(createEncryptedFileSecretStore(path, key).get('connection-1')).toBe(
      'super-secret-token',
    );
  });

  it('rejects keys with an unsafe length', () => {
    expect(() => createEncryptedFileSecretStore('unused', randomBytes(16))).toThrow(
      'SECRET_KEY_INVALID',
    );
  });
});
