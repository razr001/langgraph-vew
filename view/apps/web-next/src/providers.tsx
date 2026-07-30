'use client';

import { createI18n } from '@langgraph-view/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

export function Providers({ children }: { readonly children: ReactNode }) {
  const [i18n] = useState(() => createI18n('en'));
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
      }),
  );

  useEffect(() => {
    const saved = localStorage.getItem('langgraph-view.locale');
    if (saved === 'zh-CN' || saved === 'en') {
      void i18n.changeLanguage(saved);
    }
  }, [i18n]);

  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </I18nextProvider>
  );
}
