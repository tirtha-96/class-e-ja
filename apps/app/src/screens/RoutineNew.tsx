import { INSTITUTION_TYPES } from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Methods, ROUTINE_METHODS } from '../components/Methods';
import { Chips, Field, Page } from '../components/ui';
import { freeName, toForm, toProfile } from '../data/profiles';
import { apply, useApp } from '../data/store';

/** Another routine next to the ones that exist, such as a coaching centre besides college. */
export default function RoutineNew() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const profiles = useApp((state) => state.data.profiles);
  const [form, setForm] = useState(() => toForm());
  const set = (changes: Partial<typeof form>) => setForm((old) => ({ ...old, ...changes }));

  const start = async (to: string) => {
    // An imported routine brings its own name and details.
    if (to === '/i') return navigate(to);
    const profile = toProfile(form, freeName(t, profiles));
    await apply({ put: { profiles: [profile] }, settings: { activeProfileId: profile.id } });
    // Today goes underneath, so "back" does not create the routine a second time.
    await navigate('/', { replace: true });
    await navigate(to);
  };

  return (
    <Page title={t('routines.add')} back="/routines">
      <p className="text-muted">{t('routines.addText')}</p>
      <Field
        label={t('profile.name')}
        placeholder={t('routines.nameExample')}
        value={form.name}
        onChange={(event) => set({ name: event.target.value })}
      />
      <Chips
        label={t('profile.type')}
        options={INSTITUTION_TYPES.map((value) => ({ value, label: t(`institution.${value}`) }))}
        selected={[form.institutionType]}
        onToggle={(institutionType) => set({ institutionType })}
      />
      <h2 className="mt-2 font-bold">{t('onboarding.howTitle')}</h2>
      <Methods methods={ROUTINE_METHODS} onPick={(to) => void start(to)} />
    </Page>
  );
}
