/** Version of the exported/shared data format. Bump it together with a migration. */
export const SCHEMA_VERSION = 1;

export const LANGUAGES = ['bn', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'bn';

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language === value);
}
