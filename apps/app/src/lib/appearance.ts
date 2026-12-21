import { isLanguage } from '@class-e-ja/core';
import i18n from '../i18n';
import { useApp } from '../data/store';
import { setDark } from './bars';

let wasDark: boolean | undefined;
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function applyAppearance(): void {
  const { theme, language } = useApp.getState().data.settings;
  const dark = theme === 'dark' || (theme === 'system' && darkQuery.matches);
  document.documentElement.classList.toggle('dark', dark);
  if (dark !== wasDark) setDark(dark);
  wasDark = dark;
  if (isLanguage(language) && i18n.language !== language) void i18n.changeLanguage(language);
}

/** Keeps the page in step with the language and theme settings. */
export function watchAppearance(): void {
  applyAppearance();
  useApp.subscribe(applyAppearance);
  darkQuery.addEventListener('change', applyAppearance);
}
