import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createFileWorkspaceStore, createInMemoryWorkspaceStore } from './workspace-store.js';

describe('file workspace store', () => {
  it('persists versioned layout and preference metadata across restarts', () => {
    const directory = mkdtempSync(join(tmpdir(), 'langgraph-view-'));
    const path = join(directory, 'workspace.json');
    const first = createFileWorkspaceStore(path);
    first.update({
      graphLayouts: { agent: { node: { x: 10, y: 20 } } },
      graphBreakpoints: {},
      preferences: { locale: 'zh-CN', theme: 'dark' },
    });

    const second = createFileWorkspaceStore(path);

    expect(second.read()).toMatchObject({
      version: 2,
      preferences: { locale: 'zh-CN' },
    });
    expect(readFileSync(path, 'utf8')).not.toContain('credential');
  });

  it('migrates legacy documents without retaining saved connections', () => {
    const directory = mkdtempSync(join(tmpdir(), 'langgraph-view-'));
    const legacyPath = join(directory, 'legacy.json');
    writeFileSync(
      legacyPath,
      JSON.stringify({
        version: 1,
        connections: [
          {
            id: 'stale',
            kind: 'remote',
            name: 'Stale server',
            url: 'https://example.com',
          },
        ],
        graphLayouts: { agent: { node: { x: 10, y: 20 } } },
        preferences: { theme: 'dark' },
      }),
    );
    const legacy = createFileWorkspaceStore(legacyPath);

    expect(legacy.read()).toEqual({
      version: 2,
      graphLayouts: { agent: { node: { x: 10, y: 20 } } },
      graphBreakpoints: {},
      preferences: { theme: 'dark' },
    });
    expect(readFileSync(legacyPath, 'utf8')).not.toContain('Stale server');
  });

  it('recovers malformed files', () => {
    const directory = mkdtempSync(join(tmpdir(), 'langgraph-view-'));
    const recovered = createFileWorkspaceStore(join(directory, 'broken.json'), {
      readText: () => '{not json',
    });
    expect(recovered.read()).toEqual({
      version: 2,
      graphLayouts: {},
      graphBreakpoints: {},
      preferences: {},
    });
  });

  it('migrates v2 documents that predate graph breakpoints', () => {
    const directory = mkdtempSync(join(tmpdir(), 'langgraph-view-'));
    const legacyPath = join(directory, 'pre-breakpoint.json');
    writeFileSync(
      legacyPath,
      JSON.stringify({
        version: 2,
        graphLayouts: { agent: { node: { x: 1, y: 2 } } },
        preferences: { theme: 'light' },
      }),
    );
    const store = createFileWorkspaceStore(legacyPath);

    expect(store.read()).toEqual({
      version: 2,
      graphLayouts: { agent: { node: { x: 1, y: 2 } } },
      graphBreakpoints: {},
      preferences: { theme: 'light' },
    });
  });

  it('persists and reloads graph breakpoints', () => {
    const directory = mkdtempSync(join(tmpdir(), 'langgraph-view-'));
    const path = join(directory, 'workspace.json');
    const first = createFileWorkspaceStore(path);
    expect(first.setGraphBreakpoints('agent', { agent: 'both', tools: 'after' })).toBe(true);

    const second = createFileWorkspaceStore(path);
    expect(second.read().graphBreakpoints).toEqual({
      agent: { agent: 'both', tools: 'after' },
    });
  });

  it('rejects an invalid breakpoint map', () => {
    const store = createInMemoryWorkspaceStore();
    expect(store.setGraphBreakpoints('agent', { agent: 'sideways' })).toBe(false);
    expect(store.setGraphBreakpoints('', { agent: 'before' })).toBe(false);
    expect(store.read().graphBreakpoints).toEqual({});
  });

  it('does not mutate unrelated graph breakpoints when updating one graph', () => {
    const store = createInMemoryWorkspaceStore();
    store.setGraphBreakpoints('agent', { agent: 'before' });
    store.setGraphBreakpoints('router', { route: 'after' });

    expect(store.read().graphBreakpoints).toEqual({
      agent: { agent: 'before' },
      router: { route: 'after' },
    });
  });
});
