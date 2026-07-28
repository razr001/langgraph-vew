import { Button, cn } from '@langgraph-view/ui';
import { Box, Check, CircleDot, Maximize2, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const graphNodes = [
  {
    className: 'col-start-1 row-start-2',
    label: '__start__',
    status: 'done',
  },
  {
    className: 'col-start-1 row-start-1 sm:col-start-2',
    label: 'classify_intent',
    status: 'done',
  },
  {
    className: 'col-start-2 row-start-2 sm:row-start-3',
    label: 'route_request',
    status: 'active',
  },
  {
    className: 'col-start-2 row-start-1 sm:col-start-3 sm:row-start-2',
    label: 'generate_response',
    status: 'idle',
  },
] as const;

function GraphNode({ node }: { node: (typeof graphNodes)[number] }) {
  return (
    <button
      className={cn(
        'z-10 flex min-w-32 items-center gap-2 justify-self-center rounded-md border bg-card px-3 py-2 text-left font-mono text-xs shadow-sm transition hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        node.className,
        node.status === 'active' && 'border-primary ring-4 ring-primary/10',
      )}
      type="button"
    >
      {node.status === 'done' ? (
        <Check aria-hidden="true" className="size-3.5 text-emerald-600" />
      ) : node.status === 'active' ? (
        <CircleDot aria-hidden="true" className="size-3.5 text-primary" />
      ) : (
        <Box aria-hidden="true" className="size-3.5 text-muted-foreground" />
      )}
      {node.label}
    </button>
  );
}

export function GraphWorkspace() {
  const { t } = useTranslation();

  return (
    <div className="grid min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <section
        aria-label={t('workspace.graphs')}
        className="relative min-h-[32rem] overflow-hidden border-b bg-muted/35 lg:border-r lg:border-b-0"
      >
        <div className="absolute top-3 left-3 z-10 flex gap-1 rounded-md border bg-card p-1 shadow-sm">
          <Button aria-label={t('toolbar.search')} size="icon" variant="ghost">
            <Search aria-hidden="true" className="size-4" />
          </Button>
          <Button aria-label={t('toolbar.fit')} size="icon" variant="ghost">
            <Maximize2 aria-hidden="true" className="size-4" />
          </Button>
        </div>
        <div className="graph-grid absolute inset-0" />
        <div className="relative grid h-full min-h-[32rem] grid-cols-2 grid-rows-2 items-center gap-4 p-4 sm:grid-cols-3 sm:grid-rows-3 sm:gap-8 sm:p-20">
          {graphNodes.map((node) => (
            <GraphNode key={node.label} node={node} />
          ))}
        </div>
      </section>

      <aside aria-label={t('inspector.title')} className="min-h-52 bg-card">
        <div className="border-b px-4 py-3">
          <h2 className="text-sm font-semibold">{t('inspector.title')}</h2>
        </div>
        <div className="grid min-h-44 place-items-center p-6 text-center">
          <div>
            <Box aria-hidden="true" className="mx-auto mb-3 size-8 text-muted-foreground/55" />
            <h3 className="text-sm font-medium">{t('inspector.empty.title')}</h3>
            <p className="mx-auto mt-1 max-w-52 text-xs leading-5 text-muted-foreground">
              {t('inspector.empty.description')}
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
