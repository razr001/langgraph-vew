export type StateDiffEntry =
  | { readonly kind: 'added'; readonly path: string; readonly after: unknown }
  | { readonly kind: 'removed'; readonly path: string; readonly before: unknown }
  | {
      readonly kind: 'changed';
      readonly path: string;
      readonly before: unknown;
      readonly after: unknown;
    };

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function childPath(parent: string, key: string, isArray: boolean): string {
  if (isArray) return `${parent === '$' ? '' : parent}[${key}]`;
  return parent === '$' ? key : `${parent}.${key}`;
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
