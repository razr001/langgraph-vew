export type StateDiffEntry =
  | { readonly kind: 'added'; readonly path: string; readonly after: unknown }
  | { readonly kind: 'removed'; readonly path: string; readonly before: unknown }
  | {
      readonly kind: 'changed';
      readonly path: string;
      readonly before: unknown;
      readonly after: unknown;
    };

export interface StateDiffTreeNode {
  readonly kind: StateDiffEntry['kind'];
  readonly label: string;
  readonly path: string;
  readonly children: readonly StateDiffTreeNode[];
  readonly before?: unknown;
  readonly after?: unknown;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCollection(value: unknown): boolean {
  return Array.isArray(value) || isRecord(value);
}

function childPath(parent: string, key: string, isArray: boolean): string {
  if (isArray) return `${parent === '$' ? '' : parent}[${key}]`;
  return parent === '$' ? key : `${parent}.${key}`;
}

function childLabel(key: string, isArray: boolean): string {
  return isArray ? `[${key}]` : key;
}

function visit(before: unknown, after: unknown, path: string, output: StateDiffEntry[]) {
  if (Object.is(before, after)) return;

  const beforeCollection = Array.isArray(before) || isRecord(before);
  const afterCollection = Array.isArray(after) || isRecord(after);
  if (beforeCollection && afterCollection && Array.isArray(before) === Array.isArray(after)) {
    const beforeRecord = before as Readonly<Record<string, unknown>>;
    const afterRecord = after as Readonly<Record<string, unknown>>;
    const keys = [...new Set([...Object.keys(beforeRecord), ...Object.keys(afterRecord)])].sort();
    for (const key of keys) {
      const nextPath = childPath(path, key, Array.isArray(before));
      if (!(key in beforeRecord)) {
        output.push({ kind: 'added', path: nextPath, after: afterRecord[key] });
      } else if (!(key in afterRecord)) {
        output.push({ kind: 'removed', path: nextPath, before: beforeRecord[key] });
      } else {
        visit(beforeRecord[key], afterRecord[key], nextPath, output);
      }
    }
    return;
  }

  output.push({ kind: 'changed', path, before, after });
}

export function diffState(before: unknown, after: unknown): readonly StateDiffEntry[] {
  const output: StateDiffEntry[] = [];
  visit(before, after, '$', output);
  return output;
}

function treeNode(
  before: unknown,
  after: unknown,
  path: string,
  label: string,
  hasBefore: boolean,
  hasAfter: boolean,
): StateDiffTreeNode | undefined {
  if (hasBefore && hasAfter && Object.is(before, after)) return undefined;

  const beforeCollection = hasBefore && isCollection(before);
  const afterCollection = hasAfter && isCollection(after);
  const sameCollectionKind =
    beforeCollection && afterCollection && Array.isArray(before) === Array.isArray(after);
  const expandable =
    sameCollectionKind || (!hasBefore && afterCollection) || (!hasAfter && beforeCollection);

  if (expandable) {
    const beforeRecord = beforeCollection
      ? (before as Readonly<Record<string, unknown>>)
      : undefined;
    const afterRecord = afterCollection ? (after as Readonly<Record<string, unknown>>) : undefined;
    const keys = [
      ...new Set([...Object.keys(beforeRecord ?? {}), ...Object.keys(afterRecord ?? {})]),
    ].sort();
    const isArray = Array.isArray(beforeRecord ?? afterRecord);
    const children = keys.flatMap((key) => {
      const child = treeNode(
        beforeRecord?.[key],
        afterRecord?.[key],
        childPath(path, key, isArray),
        childLabel(key, isArray),
        beforeRecord !== undefined && key in beforeRecord,
        afterRecord !== undefined && key in afterRecord,
      );
      return child ? [child] : [];
    });
    if (children.length === 0) {
      if (!hasBefore) return { after, children, kind: 'added', label, path };
      if (!hasAfter) return { before, children, kind: 'removed', label, path };
      return undefined;
    }
    const kind = !hasBefore
      ? 'added'
      : !hasAfter
        ? 'removed'
        : children.every((child) => child.kind === children[0]?.kind)
          ? (children[0]?.kind ?? 'changed')
          : 'changed';
    return { children, kind, label, path };
  }

  if (!hasBefore) return { after, children: [], kind: 'added', label, path };
  if (!hasAfter) return { before, children: [], kind: 'removed', label, path };
  return { after, before, children: [], kind: 'changed', label, path };
}

export function diffStateTree(before: unknown, after: unknown): readonly StateDiffTreeNode[] {
  const root = treeNode(before, after, '$', '$', true, true);
  return root?.path === '$' && root.children.length > 0 ? root.children : root ? [root] : [];
}
