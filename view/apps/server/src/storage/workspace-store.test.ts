import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createWorkspaceConnectionStore } from '../connections/connection-store.js';
import { createFileWorkspaceStore } from './workspace-store.js';

describe('file workspace store', () => {
  it('persists versioned safe metadata across restarts', () => {
    const directory = mkdtempSync(join(tmpdir(), 'langgraph-view-'));
    const path = join(directory, 'workspace.json');
    const first = createFileWorkspaceStore(path);
    first.update({
      connections: [{ id: 'local', kind: 'local', name: 'Local', url: 'http://127.0.0.1:2024' }],
      graphLayouts: { agent: { node: { x: 10, y: 20 } } },
      preferences: { locale: 'zh-CN', theme: 'dark' },
    });

    const second = createFileWorkspaceStore(path);

    expect(second.read()).toMatchObject({
      version: 1,
      connections: [{ id: 'local' }],
      preferences: { locale: 'zh-CN' },
    });
    expect(readFileSync(path, 'utf8')).not.toContain('credential');
  });

  it('migrates an unversioned legacy document and recovers malformed files', () => {
    const directory = mkdtempSync(join(tmpdir(), 'langgraph-view-'));
    const legacyPath = join(directory, 'legacy.json');
    const legacy = createFileWorkspaceStore(legacyPath, {
      readText: () => JSON.stringify({ preferences: { theme: 'dark' } }),
    });
    expect(legacy.read()).toMatchObject({ version: 1, preferences: { theme: 'dark' } });

    const recovered = createFileWorkspaceStore(join(directory, 'broken.json'), {
      readText: () => '{not json',
    });
    expect(recovered.read()).toEqual({
      version: 1,
      connections: [],
      graphLayouts: {},
      preferences: {},
    });
  });

  it('persists connection metadata without plaintext credentials or runtime truth', () => {
    const directory = mkdtempSync(join(tmpdir(), 'langgraph-view-'));
    const path = join(directory, 'workspace.json');
    const workspace = createFileWorkspaceStore(path);
    const connections = createWorkspaceConnectionStore(workspace);
    connections.save({
      summary: {
        id: 'remote',
        name: 'Remote',
        kind: 'remote',
        baseUrl: 'https://example.com',
        runtime: { serverVersion: '1', hostKind: 'remote', flags: {} },
        capabilities: {} as never,
      },
      credential: 'never-write-this-secret',
      source: { kind: 'remote', url: 'https://example.com' },
    });

    const source = readFileSync(path, 'utf8');
    expect(source).toContain('"name": "Remote"');
    expect(source).not.toContain('never-write-this-secret');
    expect(source).not.toContain('threads');
    expect(source).not.toContain('checkpoints');
  });
});
