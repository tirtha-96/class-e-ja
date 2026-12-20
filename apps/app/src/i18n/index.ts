import { DEFAULT_LANGUAGE, LANGUAGES } from '@class-e-ja/core';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import bn from './bn.json';
import en from './en.json';

void i18next.use(initReactI18next).init({
  resources: { bn: { translation: bn }, en: { translation: en } },
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: LANGUAGES,
  interpolation: { escapeValue: false },
});

i18next.on('languageChanged', (language) => {
  document.documentElement.lang = language;
});

export default i18next;
