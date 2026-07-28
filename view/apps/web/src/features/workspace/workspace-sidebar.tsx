import { cn } from '@langgraph-view/ui';
import { Activity, ChevronDown, Clock3, GitBranch, Plus, Waypoints } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const navigation = [
  { icon: Waypoints, key: 'workspace.graphs' },
  { icon: GitBranch, key: 'workspace.threads' },
  { icon: Activity, key: 'workspace.runs' },
  { icon: Clock3, key: 'workspace.checkpoints' },
] as const;

export function WorkspaceSidebar({ onAddConnection }: { readonly onAddConnection: () => void }) {
  const { t } = useTranslation();

  return (
    <aside className="hidden border-r border-white/8 bg-sidebar text-sidebar-foreground md:flex md:flex-col">
      <div className="flex h-14 items-center gap-3 border-b border-white/8 px-4">
        <div className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground">
          <Waypoints aria-hidden="true" className="size-4" />
        </div>
        <div>
          <p className="text-sm font-semibold tracking-tight">{t('app.name')}</p>
          <p className="text-[0.6875rem] text-white/50">{t('app.tagline')}</p>
        </div>
      </div>

      <nav aria-label={t('workspace.overview')} className="flex-1 space-y-1 p-2">
        {navigation.map(({ icon: Icon, key }, index) => (
          <button
            className={cn(
              'flex h-9 w-full items-center gap-3 rounded-md px-3 text-sm text-white/62 transition-colors hover:bg-white/6 hover:text-white',
              index === 0 && 'bg-white/9 text-white',
            )}
            key={key}
            type="button"
          >
            <Icon aria-hidden="true" className="size-4" />
            {t(key)}
          </button>
        ))}
      </nav>

      <div className="border-t border-white/8 p-3">
        <button
          className="mb-2 flex h-9 w-full items-center justify-center gap-2 rounded-md border border-white/12 text-xs font-medium text-white/75 hover:bg-white/6 hover:text-white"
          onClick={onAddConnection}
          type="button"
        >
          <Plus aria-hidden="true" className="size-3.5" />
          {t('connection.add')}
        </button>
        <div className="flex items-center gap-2 rounded-md bg-white/5 px-3 py-2">
          <span className="relative flex size-2" aria-hidden="true">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-40" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">{t('connection.environment')}</p>
            <p className="text-[0.6875rem] text-white/45">{t('connection.latency')}</p>
          </div>
          <ChevronDown aria-hidden="true" className="size-3.5 text-white/40" />
        </div>
      </div>
    </aside>
  );
}
