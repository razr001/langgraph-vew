import { cn } from '@langgraph-view/ui';
import { Activity, Clock3, GitBranch, Waypoints } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const navigation = [
  { icon: Waypoints, key: 'workspace.graphs' },
  { icon: GitBranch, key: 'workspace.threads' },
  { icon: Activity, key: 'workspace.runs' },
  { icon: Clock3, key: 'workspace.checkpoints' },
] as const;

export function WorkspaceSidebar() {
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
    </aside>
  );
}
