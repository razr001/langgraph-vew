import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import * as z from 'zod';

const pointSchema = z.object({ x: z.number(), y: z.number() });
const graphLayoutSchema = z.record(z.string(), pointSchema);
const breakpointKindSchema = z.enum(['before', 'after', 'both']);
const nodeBreakpointMapSchema = z.record(z.string(), breakpointKindSchema);
const graphBreakpointsSchema = z.record(z.string(), nodeBreakpointMapSchema);
const workspaceSchema = z
  .object({
    version: z.literal(2),
    graphLayouts: z.record(z.string(), graphLayoutSchema),
    graphBreakpoints: graphBreakpointsSchema.default({}),
    preferences: z.object({
      locale: z.enum(['en', 'zh-CN']).optional(),
      theme: z.enum(['dark', 'light']).optional(),
    }),
  })
  .strict();
const workspaceUpdateSchema = workspaceSchema.omit({ version: true });

export type WorkspaceSnapshot = z.infer<typeof workspaceSchema>;
export type WorkspaceUpdate = Omit<WorkspaceSnapshot, 'version'>;
export interface WorkspaceStore {
  read(): WorkspaceSnapshot;
  setGraphLayout(graphId: string, layout: unknown): boolean;
  setGraphBreakpoints(graphId: string, breakpoints: unknown): boolean;
  setPreferences(preferences: unknown): boolean;
  update(update: WorkspaceUpdate): void;
}

export function parseWorkspaceUpdate(input: unknown): WorkspaceUpdate | undefined {
  const result = workspaceUpdateSchema.safeParse(input);
  return result.success ? result.data : undefined;
}

const emptyWorkspace = (): WorkspaceSnapshot => ({
  version: 2,
  graphLayouts: {},
  graphBreakpoints: {},
  preferences: {},
});

function migrate(input: unknown): WorkspaceSnapshot {
  const current = workspaceSchema.safeParse(input);
  if (current.success) return current.data;
  const legacy = z
    .object({
      version: z.literal(1).optional(),
      connections: z.array(z.unknown()).optional(),
      graphLayouts: z.record(z.string(), graphLayoutSchema).optional(),
      preferences: workspaceSchema.shape.preferences.optional(),
    })
    .safeParse(input);
  return legacy.success
    ? {
        version: 2,
        graphLayouts: legacy.data.graphLayouts ?? {},
        graphBreakpoints: {},
        preferences: legacy.data.preferences ?? {},
      }
    : emptyWorkspace();
}

export function createFileWorkspaceStore(
  path: string,
  dependencies: { readonly readText?: (() => string) | undefined } = {},
) {
  let snapshot = emptyWorkspace();
  let migrated = false;
  try {
    const source = dependencies.readText?.() ?? readFileSync(path, 'utf8');
    const parsed = JSON.parse(source) as unknown;
    snapshot = migrate(parsed);
    migrated = !workspaceSchema.safeParse(parsed).success;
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

  if (migrated) persist();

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
    setGraphBreakpoints(graphId, breakpoints) {
      const parsed = nodeBreakpointMapSchema.safeParse(breakpoints);
      if (!parsed.success || graphId.length === 0) return false;
      snapshot = {
        ...snapshot,
        graphBreakpoints: { ...snapshot.graphBreakpoints, [graphId]: parsed.data },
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
    update(update) {
      snapshot = workspaceSchema.parse({ ...update, version: 2 });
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
    setGraphBreakpoints(graphId, breakpoints) {
      const parsed = nodeBreakpointMapSchema.safeParse(breakpoints);
      if (!parsed.success || graphId.length === 0) return false;
      snapshot = {
        ...snapshot,
        graphBreakpoints: { ...snapshot.graphBreakpoints, [graphId]: parsed.data },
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
      snapshot = workspaceSchema.parse({ ...update, version: 2 });
    },
  };
}
