'use client';

import { Button } from '@langgraph-view/ui';
import { Languages, Moon, Sun, Waypoints } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

type Theme = 'dark' | 'light';

export function AppShell() {
  const { i18n, t } = useTranslation();
  const [theme, setTheme] = useState<Theme>('light');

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

  return (
    <div className="min-h-dvh bg-background text-card-foreground">
      <main className="grid min-h-dvh min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr]">
        <header className="flex h-14 items-center gap-3 border-b bg-card px-3 sm:px-4">
          <Waypoints aria-hidden="true" className="size-5 text-primary md:hidden" />
          <h1 className="sr-only">{t('app.name')}</h1>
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
      </main>
    </div>
  );
}
