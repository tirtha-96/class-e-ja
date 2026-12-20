import type { Language } from '@class-e-ja/core';
import bn from './bn.json';
import en from './en.json';

export const translations = { bn, en };

/** The address of a page in a language. Bangla is the default and has no prefix. */
export const pathFor = (language: Language, page = '') =>
  `${language === 'bn' ? '' : '/en'}/${page}`;

/** The web app. Without an address, the site says "coming soon" instead of linking nowhere. */
export const APP_URL: string | undefined =
  import.meta.env.PUBLIC_APP_URL || (import.meta.env.DEV ? 'http://localhost:5173' : undefined);

export const CONTACT_EMAIL: string | undefined = import.meta.env.PUBLIC_CONTACT_EMAIL;
