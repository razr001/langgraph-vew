'use client';

import type { Assistant } from '@langgraph-view/langgraph-client';
import { Button } from '@langgraph-view/ui';
import { useQuery } from '@tanstack/react-query';
import { Languages, Moon, Sun, Waypoints } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConnectionAddressBar } from '../features/connections/connection-address-bar';
import type { ConnectedServer } from '../features/connections/connection-api';

type Theme = 'dark' | 'light';

export function AppShell() {
  const { i18n, t } = useTranslation();
  const [theme, setTheme] = useState<Theme>('light');
  const [connection, setConnection] = useState<ConnectedServer>();

  useEffect(() => {
    const saved = localStorage.getItem('langgraph-view.theme');
    if (saved === 'dark' || saved === 'light') setTheme(saved);
  }, []);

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
    await fetch('/api/workspace/preferences', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locale }),
    }).catch(() => undefined);
  }

  function applyTheme(next: Theme) {
    setTheme(next);
    void fetch('/api/workspace/preferences', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ theme: next }),
    }).catch(() => undefined);
  }

  const graphs = useQuery({
    queryKey: ['graphs', connection?.id],
    queryFn: async () => {
      const response = await fetch(`/api/connections/${connection?.id ?? ''}/graphs`);
      if (!response.ok) throw new Error('GRAPHS_FAILED');
      return ((await response.json()) as { data: readonly Assistant[] }).data;
    },
    enabled: connection !== undefined,
  });

  return (
    <div className="min-h-dvh bg-background text-card-foreground">
      <main className="grid min-h-dvh min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr]">
        <header className="flex h-14 items-center gap-3 border-b bg-card px-3 sm:px-4">
          <Waypoints aria-hidden="true" className="size-5 text-primary md:hidden" />
          <h1 className="sr-only">{t('app.name')}</h1>
          <ConnectionAddressBar
            onConnected={(next) => {
              setConnection(next);
            }}
            onConnecting={() => {
              setConnection(undefined);
            }}
          />
          <div className="ml-auto flex shrink-0 items-center gap-1">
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
              aria-label={t('theme.change')}
              onClick={() => {
                applyTheme(theme === 'dark' ? 'light' : 'dark');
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
          </div>
        </header>

        <section className="min-h-0 min-w-0 overflow-auto p-4">
          {connection ? (
            <div className="mx-auto max-w-2xl space-y-3">
              <h2 className="text-sm font-semibold text-muted-foreground">{t('graph.select')}</h2>
              {graphs.isPending ? (
                <p className="text-sm text-muted-foreground">{t('graph.loading')}</p>
              ) : null}
              {graphs.isError ? <p className="text-sm text-red-600">{t('graph.error')}</p> : null}
              <ul className="divide-y rounded-md border">
                {graphs.data?.map((assistant) => (
                  <li
                    className="flex items-center justify-between gap-3 px-3 py-2"
                    key={assistant.assistantId}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{assistant.name}</span>
                      <span className="block truncate font-mono text-xs text-muted-foreground">
                        {assistant.graphId}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mx-auto max-w-2xl text-sm text-muted-foreground">{t('graph.connect')}</p>
          )}
        </section>
      </main>
    </div>
  );
}
