import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import * as z from 'zod';

const pointSchema = z.object({ x: z.number(), y: z.number() });
const graphLayoutSchema = z.record(z.string(), pointSchema);
const connectionSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['local', 'docker', 'remote']),
  name: z.string().min(1),
  url: z.string().min(1),
});
const workspaceSchema = z.object({
  version: z.literal(1),
  connections: z.array(connectionSchema),
  graphLayouts: z.record(z.string(), graphLayoutSchema),
  preferences: z.object({
    locale: z.enum(['en', 'zh-CN']).optional(),
    theme: z.enum(['dark', 'light']).optional(),
  }),
});
const workspaceUpdateSchema = workspaceSchema.omit({ version: true });

export type WorkspaceSnapshot = z.infer<typeof workspaceSchema>;
export type WorkspaceUpdate = Omit<WorkspaceSnapshot, 'version'>;
export interface WorkspaceStore {
  read(): WorkspaceSnapshot;
  setGraphLayout(graphId: string, layout: unknown): boolean;
  setPreferences(preferences: unknown): boolean;
  update(update: WorkspaceUpdate): void;
}

export function parseWorkspaceUpdate(input: unknown): WorkspaceUpdate | undefined {
  const result = workspaceUpdateSchema.safeParse(input);
  return result.success ? result.data : undefined;
}

const emptyWorkspace = (): WorkspaceSnapshot => ({
  version: 1,
  connections: [],
  graphLayouts: {},
  preferences: {},
});

function migrate(input: unknown): WorkspaceSnapshot {
  const current = workspaceSchema.safeParse(input);
  if (current.success) return current.data;
  const legacy = z
    .object({
      connections: z.array(connectionSchema).optional(),
      graphLayouts: z.record(z.string(), graphLayoutSchema).optional(),
      preferences: workspaceSchema.shape.preferences.optional(),
    })
    .safeParse(input);
  return legacy.success
    ? {
        version: 1,
        connections: legacy.data.connections ?? [],
        graphLayouts: legacy.data.graphLayouts ?? {},
        preferences: legacy.data.preferences ?? {},
      }
    : emptyWorkspace();
}

export function createFileWorkspaceStore(
  path: string,
  dependencies: { readonly readText?: (() => string) | undefined } = {},
) {
  let snapshot = emptyWorkspace();
  try {
    const source = dependencies.readText?.() ?? readFileSync(path, 'utf8');
    snapshot = migrate(JSON.parse(source) as unknown);
  } catch {
    snapshot = emptyWorkspace();
  }

  function persist() {
    mkdirSync(dirname(path), { recursive: true });
    const temporaryPath = `${path}.tmp`;
    writeFileSync(temporaryPath, `${JSON.stringify(snapshot, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    });
    renameSync(temporaryPath, path);
  }

  const store: WorkspaceStore = {
    read(): WorkspaceSnapshot {
      return structuredClone(snapshot);
    },
    setGraphLayout(graphId, layout) {
      const parsed = graphLayoutSchema.safeParse(layout);
      if (!parsed.success || graphId.length === 0) return false;
      snapshot = {
        ...snapshot,
        graphLayouts: { ...snapshot.graphLayouts, [graphId]: parsed.data },
      };
      persist();
      return true;
    },
    setPreferences(preferences) {
      const parsed = workspaceSchema.shape.preferences.partial().safeParse(preferences);
      if (!parsed.success) return false;
      snapshot = { ...snapshot, preferences: { ...snapshot.preferences, ...parsed.data } };
      persist();
      return true;
    },
    update(update: WorkspaceUpdate): void {
      snapshot = workspaceSchema.parse({ ...update, version: 1 });
      persist();
    },
  };
  return store;
}

export function createInMemoryWorkspaceStore(): WorkspaceStore {
  let snapshot = emptyWorkspace();
  return {
    read: () => structuredClone(snapshot),
    setGraphLayout(graphId, layout) {
      const parsed = graphLayoutSchema.safeParse(layout);
      if (!parsed.success || graphId.length === 0) return false;
      snapshot = {
        ...snapshot,
        graphLayouts: { ...snapshot.graphLayouts, [graphId]: parsed.data },
      };
      return true;
    },
    setPreferences(preferences) {
      const parsed = workspaceSchema.shape.preferences.partial().safeParse(preferences);
      if (!parsed.success) return false;
      snapshot = { ...snapshot, preferences: { ...snapshot.preferences, ...parsed.data } };
      return true;
    },
    update(update) {
      snapshot = workspaceSchema.parse({ ...update, version: 1 });
    },
  };
}
