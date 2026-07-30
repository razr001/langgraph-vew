import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import * as z from 'zod';

const encryptedValueSchema = z.object({
  ciphertext: z.string(),
  iv: z.string(),
  tag: z.string(),
});
const fileSchema = z.object({
  version: z.literal(1),
  values: z.record(z.string(), encryptedValueSchema),
});

export interface SecretStore {
  get(id: string): string | undefined;
  set(id: string, value: string): void;
}

export function createEncryptedFileSecretStore(path: string, key: Uint8Array): SecretStore {
  if (key.byteLength !== 32) throw new Error('SECRET_KEY_INVALID');
  let values: z.infer<typeof fileSchema>['values'] = {};
  try {
    values = fileSchema.parse(JSON.parse(readFileSync(path, 'utf8')) as unknown).values;
  } catch {
    values = {};
  }

  return {
    get(id) {
      const encrypted = values[id];
      if (!encrypted) return undefined;
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(encrypted.iv, 'base64'));
      decipher.setAuthTag(Buffer.from(encrypted.tag, 'base64'));
      return Buffer.concat([
        decipher.update(Buffer.from(encrypted.ciphertext, 'base64')),
        decipher.final(),
      ]).toString('utf8');
    },
    set(id, value) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
      values = {
        ...values,
        [id]: {
          ciphertext: ciphertext.toString('base64'),
          iv: iv.toString('base64'),
          tag: cipher.getAuthTag().toString('base64'),
        },
      };
      mkdirSync(dirname(path), { recursive: true });
      const temporaryPath = `${path}.tmp`;
      writeFileSync(temporaryPath, `${JSON.stringify({ version: 1, values }, null, 2)}\n`, {
        encoding: 'utf8',
        mode: 0o600,
      });
      renameSync(temporaryPath, path);
    },
  };
}
