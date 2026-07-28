import '@fontsource-variable/ibm-plex-sans';
import './styles.css';

import { createI18n, type SupportedLocale } from '@langgraph-view/i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';

import { AppShell } from './app/app-shell.js';

const savedLocale = localStorage.getItem('langgraph-view.locale');
const locale: SupportedLocale = savedLocale === 'zh-CN' ? 'zh-CN' : 'en';
const rootElement = document.querySelector('#root');

if (rootElement === null) {
  throw new Error('Application root element was not found.');
}

createRoot(rootElement).render(
  <StrictMode>
    <I18nextProvider i18n={createI18n(locale)}>
      <AppShell />
    </I18nextProvider>
  </StrictMode>,
);
