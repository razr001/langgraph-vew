import { createInstance, type i18n } from 'i18next';

import { catalogs, defaultLocale, type SupportedLocale } from './catalogs.js';

export function createI18n(locale: SupportedLocale = defaultLocale): i18n {
  const instance = createInstance();
  void instance.init({
    fallbackLng: defaultLocale,
    initAsync: false,
    interpolation: {
      escapeValue: false,
    },
    keySeparator: false,
    lng: locale,
    resources: {
      en: { translation: catalogs.en },
      'zh-CN': { translation: catalogs['zh-CN'] },
    },
    supportedLngs: Object.keys(catalogs),
  });
  return instance;
}
