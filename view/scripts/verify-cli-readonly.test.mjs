import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { calculateDirectoryFingerprint } from './verify-cli-readonly.mjs';

const temporaryDirectories = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

async function createFixture() {
  const root = await mkdtemp(join(tmpdir(), 'langgraph-view-integrity-'));
  temporaryDirectories.push(root);
  await mkdir(join(root, 'nested'));
  await writeFile(join(root, 'alpha.txt'), 'alpha\n');
  await writeFile(join(root, 'nested', 'beta.txt'), 'beta\n');
  return root;
}

describe('calculateDirectoryFingerprint', () => {
  it('returns the same fingerprint for unchanged content', async () => {
    const root = await createFixture();

    const first = await calculateDirectoryFingerprint(root);
    const second = await calculateDirectoryFingerprint(root);

    expect(second).toBe(first);
  });

  it('changes when tracked file content changes', async () => {
    const root = await createFixture();
    const before = await calculateDirectoryFingerprint(root);

    await writeFile(join(root, 'nested', 'beta.txt'), 'changed\n');

    await expect(calculateDirectoryFingerprint(root)).resolves.not.toBe(before);
  });

  it('ignores generated cache directories', async () => {
    const root = await createFixture();
    const before = await calculateDirectoryFingerprint(root);

    await mkdir(join(root, '__pycache__'));
    await writeFile(join(root, '__pycache__', 'module.pyc'), 'generated');

    await expect(calculateDirectoryFingerprint(root)).resolves.toBe(before);
  });
});
