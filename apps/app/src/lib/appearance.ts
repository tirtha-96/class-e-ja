import { isLanguage } from '@class-e-ja/core';
import i18n from '../i18n';
import { useApp } from '../data/store';

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function applyAppearance(): void {
  const { theme, language } = useApp.getState().data.settings;
  const dark = theme === 'dark' || (theme === 'system' && darkQuery.matches);
  document.documentElement.classList.toggle('dark', dark);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#0c0a09' : '#fafaf9');
  if (isLanguage(language) && i18n.language !== language) void i18n.changeLanguage(language);
}

/** Keeps the page in step with the language and theme settings. */
export function watchAppearance(): void {
  applyAppearance();
  useApp.subscribe(applyAppearance);
  darkQuery.addEventListener('change', applyAppearance);
}
