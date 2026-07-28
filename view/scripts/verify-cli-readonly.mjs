import { createHash } from 'node:crypto';
import { readFile, readdir, readlink } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const excludedDirectoryNames = new Set([
  '.git',
  '.mypy_cache',
  '.pytest_cache',
  '.ruff_cache',
  '.turbo',
  '__pycache__',
  'build',
  'dist',
  'node_modules',
]);

function compareNames(left, right) {
  if (left.name < right.name) return -1;
  if (left.name > right.name) return 1;
  return 0;
}

async function collectEntries(root, currentDirectory, entries) {
  const directoryEntries = await readdir(currentDirectory, {
    withFileTypes: true,
  });

  for (const entry of directoryEntries.sort(compareNames)) {
    const absolutePath = join(currentDirectory, entry.name);
    const relativePath = relative(root, absolutePath).split(sep).join('/');

    if (entry.isDirectory()) {
      if (!excludedDirectoryNames.has(entry.name)) {
        await collectEntries(root, absolutePath, entries);
      }
      continue;
    }

    if (entry.isSymbolicLink()) {
      entries.push({
        content: Buffer.from(await readlink(absolutePath), 'utf8'),
        path: relativePath,
        type: 'symlink',
      });
      continue;
    }

    if (entry.isFile()) {
      entries.push({
        content: await readFile(absolutePath),
        path: relativePath,
        type: 'file',
      });
    }
  }
}

export async function calculateDirectoryFingerprint(directory) {
  const root = resolve(directory);
  const entries = [];
  await collectEntries(root, root, entries);

  const fingerprint = createHash('sha256');
  for (const entry of entries) {
    fingerprint.update(entry.type);
    fingerprint.update('\0');
    fingerprint.update(entry.path);
    fingerprint.update('\0');
    fingerprint.update(entry.content);
    fingerprint.update('\0');
  }

  return fingerprint.digest('hex');
}

async function verifyCliReference() {
  const scriptDirectory = dirname(fileURLToPath(import.meta.url));
  const cliDirectory = resolve(scriptDirectory, '../../cli');
  const baselinePath = join(scriptDirectory, 'cli-reference.sha256');
  const expected = (await readFile(baselinePath, 'utf8')).trim();
  const actual = await calculateDirectoryFingerprint(cliDirectory);

  if (actual !== expected) {
    throw new Error(
      [
        'The read-only cli/ reference differs from its approved baseline.',
        `Expected: ${expected}`,
        `Actual:   ${actual}`,
        'Do not update the baseline unless the project owner explicitly approves a new reference source.',
      ].join('\n'),
    );
  }

  process.stdout.write(`cli/ reference verified (${actual.slice(0, 12)}).\n`);
}

const isDirectExecution =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (isDirectExecution) {
  await verifyCliReference();
}
