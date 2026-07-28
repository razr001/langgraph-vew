import { Button } from '@langgraph-view/ui';
import { Check, Languages, Moon, Play, Plus, Sun, Waypoints } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { GraphWorkspace } from '../features/workspace/graph-workspace.js';
import { WorkspaceSidebar } from '../features/workspace/workspace-sidebar.js';
import { ConnectionDialog } from '../features/connections/connection-dialog.js';

type Theme = 'dark' | 'light';

function readInitialTheme(): Theme {
  return localStorage.getItem('langgraph-view.theme') === 'dark' ? 'dark' : 'light';
}

export function AppShell() {
  const { i18n, t } = useTranslation();
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const [isConnectionDialogOpen, setIsConnectionDialogOpen] = useState(false);
  const [connectionId, setConnectionId] = useState<string>();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('langgraph-view.theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = i18n.resolvedLanguage === 'zh-CN' ? 'zh-CN' : 'en';
  }, [i18n.resolvedLanguage]);

  async function toggleLocale() {
    const locale = i18n.resolvedLanguage === 'zh-CN' ? 'en' : 'zh-CN';
    await i18n.changeLanguage(locale);
    localStorage.setItem('langgraph-view.locale', locale);
  }

  return (
    <div className="grid min-h-screen grid-cols-1 bg-background text-card-foreground md:grid-cols-[15rem_1fr]">
      <WorkspaceSidebar
        onAddConnection={() => {
          setIsConnectionDialogOpen(true);
        }}
      />

      <main className="grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto]">
        <header className="flex h-14 items-center gap-3 border-b bg-card px-3 sm:px-4">
          <Waypoints aria-hidden="true" className="size-5 text-primary md:hidden" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate font-mono text-sm font-semibold">customer-support</h1>
              <span className="hidden items-center gap-1 rounded-full border bg-muted px-2 py-0.5 text-[0.6875rem] text-muted-foreground sm:inline-flex">
                <Check aria-hidden="true" className="size-3 text-emerald-600" />
                {t('connection.connected')}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">local / agent</p>
          </div>

          <Button
            aria-label={t('locale.change')}
            onClick={() => {
              void toggleLocale();
            }}
            size="icon"
            variant="ghost"
          >
            <Languages aria-hidden="true" className="size-4" />
          </Button>
          <Button
            aria-label={t('connection.add')}
            className="md:hidden"
            onClick={() => {
              setIsConnectionDialogOpen(true);
            }}
            size="icon"
            variant="ghost"
          >
            <Plus aria-hidden="true" className="size-4" />
          </Button>
          <Button
            aria-label={t('theme.change')}
            onClick={() => {
              setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
            }}
            size="icon"
            variant="ghost"
          >
            {theme === 'dark' ? (
              <Sun aria-hidden="true" className="size-4" />
            ) : (
              <Moon aria-hidden="true" className="size-4" />
            )}
          </Button>
          <Button aria-label={t('run.start')} size="sm">
            <Play aria-hidden="true" className="size-3.5 fill-current" />
            <span className="hidden sm:inline">{t('run.start')}</span>
          </Button>
        </header>

        <GraphWorkspace connectionId={connectionId} />

        <section aria-labelledby="timeline-title" className="border-t bg-card">
          <div className="flex h-10 items-center gap-2 px-4">
            <h2 className="text-xs font-semibold" id="timeline-title">
              {t('timeline.title')}
            </h2>
            <span className="text-xs text-muted-foreground">{t('timeline.empty')}</span>
          </div>
        </section>
      </main>
      {isConnectionDialogOpen ? (
        <ConnectionDialog
          onConnected={(connection) => {
            setConnectionId(connection.id);
          }}
          onClose={() => {
            setIsConnectionDialogOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
