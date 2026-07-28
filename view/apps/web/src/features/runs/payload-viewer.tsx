import { Button } from '@langgraph-view/ui';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const MAX_PREVIEW_CHARACTERS = 20_000;

export function PayloadViewer({ value }: { readonly value: unknown }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const serialized = value === undefined ? 'undefined' : JSON.stringify(value, null, 2);
  const isTruncated = serialized.length > MAX_PREVIEW_CHARACTERS;
  const preview = isTruncated ? `${serialized.slice(0, MAX_PREVIEW_CHARACTERS)}\n…` : serialized;

  async function copyPayload() {
    await navigator.clipboard.writeText(serialized);
    setCopied(true);
  }

  return (
    <div className="min-w-0 rounded-md border bg-muted/35">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="text-xs font-medium">{t('inspector.payload')}</span>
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
      {isTruncated ? (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
          {t('inspector.payload.truncated')}
        </p>
      ) : null}
    </div>
  );
}
