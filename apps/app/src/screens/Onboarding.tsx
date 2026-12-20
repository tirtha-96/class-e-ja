import { INSTITUTION_TYPES, LANGUAGES } from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Icon, type IconName } from '../components/Icon';
import { Button, Chips, Field } from '../components/ui';
import { toForm, toProfile } from '../data/profiles';
import { apply, useSettings } from '../data/store';
import { useFormat } from '../lib/format';
import { canScan } from '../scan/api';

const methods: { to: string; icon: IconName; key: string }[] = [
  ...(canScan ? [{ to: '/scan', icon: 'scan' as const, key: 'scan' }] : []),
  { to: '/class/new', icon: 'edit', key: 'manual' },
  { to: '/i', icon: 'share', key: 'import' },
];

export default function Onboarding() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const format = useFormat();
  const { language } = useSettings();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(() => toForm());
  const set = (changes: Partial<typeof form>) => setForm((old) => ({ ...old, ...changes }));

  const start = async (to: string) => {
    // An imported routine brings its own profile, so none is created here.
    if (to === '/i') return navigate(to);
    const profile = toProfile(form, t('profile.defaultName'));
    await apply({ put: { profiles: [profile] }, settings: { activeProfileId: profile.id } });
    // Ask the browser not to clear the routine when the phone runs low on space.
    void navigator.storage?.persist?.().catch(() => false);
    // Today goes underneath, so "back" from the next screen does not leave the app.
    await navigate('/', { replace: true });
    if (to !== '/') await navigate(to);
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-6 pt-[max(3rem,env(safe-area-inset-top))]">
      <p className="text-sm font-semibold text-muted">
        {t('onboarding.step', { n: format.num(step + 1), total: format.num(3) })}
      </p>
      {step === 0 && (
        <>
          <img src="/icon.svg" alt="" className="size-20 rounded-[20px]" />
          <div>
            <h1 className="text-3xl font-bold">{t('app.name')}</h1>
            <p className="mt-2 text-lg text-muted">{t('app.tagline')}</p>
          </div>
          <Chips
            label={t('language.choose')}
            options={LANGUAGES.map((value) => ({ value, label: t(`language.${value}`) }))}
            selected={[language]}
            onToggle={(value) => void apply({ settings: { language: value } })}
          />
          <p className="text-muted">{t('onboarding.promise')}</p>
          <Button className="sticky bottom-4 mt-auto" onClick={() => setStep(1)}>
            {t('common.next')}
          </Button>
        </>
      )}
      {step === 1 && (
        <>
          <h1 className="text-2xl font-bold">{t('onboarding.whereTitle')}</h1>
          <Chips
            hideLabel
            label={t('profile.type')}
            options={INSTITUTION_TYPES.map((value) => ({
              value,
              label: t(`institution.${value}`),
            }))}
            selected={[form.institutionType]}
            onToggle={(institutionType) => set({ institutionType })}
          />
          <Field
            label={t('profile.institution')}
            hint={t('common.optional')}
            value={form.institutionName}
            onChange={(event) => set({ institutionName: event.target.value })}
          />
          <Field
            label={t('profile.section')}
            hint={t('common.optional')}
            value={form.section}
            onChange={(event) => set({ section: event.target.value })}
          />
          <div className="sticky bottom-0 -mx-6 mt-auto flex gap-2 bg-page px-6 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button variant="secondary" onClick={() => setStep(0)}>
              {t('common.back')}
            </Button>
            <Button className="flex-1" onClick={() => setStep(2)}>
              {t('common.next')}
            </Button>
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <h1 className="text-2xl font-bold">{t('onboarding.howTitle')}</h1>
          <div className="flex flex-col gap-3">
            {methods.map(({ to, icon, key }) => (
              <button
                key={key}
                type="button"
                onClick={() => void start(to)}
                className="flex min-h-20 items-center gap-4 rounded-[20px] border border-line bg-card p-4 text-left shadow-sm"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-tint text-link">
                  <Icon name={icon} />
                </span>
                <span>
                  <span className="block font-bold">{t(`onboarding.${key}`)}</span>
                  <span className="block text-sm text-muted">{t(`onboarding.${key}Hint`)}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="sticky bottom-0 -mx-6 mt-auto flex gap-2 bg-page px-6 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button variant="secondary" onClick={() => setStep(1)}>
              {t('common.back')}
            </Button>
            <Button variant="ghost" className="flex-1" onClick={() => void start('/')}>
              {t('onboarding.later')}
            </Button>
          </div>
        </>
      )}
    </main>
  );
}
