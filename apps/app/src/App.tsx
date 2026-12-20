import { LANGUAGES } from '@class-e-ja/core';
import { useTranslation } from 'react-i18next';

export function App() {
  const { t, i18n } = useTranslation();

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-stone-50 p-6 text-center text-stone-900 dark:bg-stone-950 dark:text-stone-50">
      <img src="/icon.svg" alt="" className="size-20 rounded-[20px]" />
      <h1 className="text-3xl font-bold">{t('app.name')}</h1>
      <p className="text-lg">{t('app.tagline')}</p>
      <p className="max-w-sm text-stone-600 dark:text-stone-400">{t('app.status')}</p>
      <div role="group" aria-label={t('language.switch')} className="flex gap-2">
        {LANGUAGES.map((language) => (
          <button
            key={language}
            type="button"
            lang={language}
            aria-pressed={i18n.language === language}
            onClick={() => void i18n.changeLanguage(language)}
            className="min-h-12 min-w-24 rounded-2xl border border-stone-300 px-4 font-medium transition-colors duration-200 aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-white motion-reduce:transition-none dark:border-stone-700"
          >
            {t(`language.${language}`)}
          </button>
        ))}
      </div>
    </main>
  );
}
