'use client';

import { Button } from '@langgraph-view/ui';
import { Check, Copy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

const MAX_PREVIEW_CHARACTERS = 20_000;
const MAX_COLLECTION_ITEMS = 100;

function createBoundedPreview(value: unknown): {
  readonly preview: string;
  readonly truncated: boolean;
} {
  let truncated = false;
  const seen = new WeakSet<object>();
  function visit(current: unknown, depth: number): unknown {
    if (typeof current === 'string' && current.length > MAX_PREVIEW_CHARACTERS) {
      truncated = true;
      return `${current.slice(0, MAX_PREVIEW_CHARACTERS)}…`;
    }
    if (typeof current !== 'object' || current === null) return current;
    if (seen.has(current)) {
      truncated = true;
      return '[Circular]';
    }
    if (depth >= 8) {
      truncated = true;
      return '[Max depth]';
    }
    seen.add(current);
    if (Array.isArray(current)) {
      if (current.length > MAX_COLLECTION_ITEMS) truncated = true;
      return current.slice(0, MAX_COLLECTION_ITEMS).map((item) => visit(item, depth + 1));
    }
    const entries = Object.entries(current);
    if (entries.length > MAX_COLLECTION_ITEMS) truncated = true;
    return Object.fromEntries(
      entries.slice(0, MAX_COLLECTION_ITEMS).map(([key, item]) => [key, visit(item, depth + 1)]),
    );
  }

  const serialized = value === undefined ? 'undefined' : JSON.stringify(visit(value, 0), null, 2);
  return serialized.length > MAX_PREVIEW_CHARACTERS
    ? { preview: `${serialized.slice(0, MAX_PREVIEW_CHARACTERS)}\n…`, truncated: true }
    : { preview: serialized, truncated };
}

export function PayloadViewer({
  label,
  value,
}: {
  readonly label?: string | undefined;
  readonly value: unknown;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const { preview, truncated } = useMemo(() => createBoundedPreview(value), [value]);

  async function copyPayload() {
    const serialized = value === undefined ? 'undefined' : JSON.stringify(value, null, 2);
    await navigator.clipboard.writeText(serialized);
    setCopied(true);
  }

  return (
    <div className="min-w-0 rounded-md border bg-muted/35">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="text-xs font-medium">{label ?? t('inspector.payload')}</span>
        <Button
          aria-label={copied ? t('inspector.copied') : t('inspector.copy')}
          onClick={() => {
            void copyPayload();
          }}
          size="sm"
          variant="ghost"
        >
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? t('inspector.copied') : t('inspector.copy')}
        </Button>
      </div>
      <pre className="max-h-80 overflow-auto p-3 font-mono text-xs leading-5 whitespace-pre">
        {preview}
      </pre>
      {truncated ? (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
          {t('inspector.payload.truncated')}
        </p>
      ) : null}
    </div>
  );
}
