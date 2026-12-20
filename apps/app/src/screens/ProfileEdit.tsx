import { INSTITUTION_TYPES, weekOrder } from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button, Chips, Field, Page } from '../components/ui';
import { toForm, toProfile } from '../data/profiles';
import { apply, useRoutine } from '../data/store';
import { showToast } from '../lib/toast';

export default function ProfileEdit() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { profile } = useRoutine();
  const [form, setForm] = useState(() => toForm(profile));
  const [week, setWeek] = useState(() => ({
    weekStartsOn: profile.weekStartsOn,
    weekendDays: profile.weekendDays,
    timezone: profile.timezone,
  }));
  const set = (changes: Partial<typeof form>) => setForm((old) => ({ ...old, ...changes }));

  const save = async () => {
    const next = { ...toProfile(form, t('profile.defaultName'), profile), ...week };
    showToast(t('profile.saved'), await apply({ put: { profiles: [next] } }));
    void navigate(-1);
  };

  return (
    <Page title={t('profile.edit')} back="/settings">
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Field
          label={t('profile.name')}
          value={form.name}
          onChange={(event) => set({ name: event.target.value })}
        />
        <Chips
          label={t('profile.type')}
          options={INSTITUTION_TYPES.map((value) => ({ value, label: t(`institution.${value}`) }))}
          selected={[form.institutionType]}
          onToggle={(institutionType) => set({ institutionType })}
        />
        {(
          [
            ['institutionName', 'institution'],
            ['section', 'section'],
            ['group', 'group'],
            ['shift', 'shift'],
          ] as const
        ).map(([field, label]) => (
          <Field
            key={field}
            label={t(`profile.${label}`)}
            value={form[field]}
            onChange={(event) => set({ [field]: event.target.value })}
          />
        ))}
        <Chips
          label={t('profile.weekend')}
          options={weekOrder(6).map((value) => ({ value, label: t(`weekday.short.${value}`) }))}
          selected={week.weekendDays}
          onToggle={(day) =>
            setWeek({
              ...week,
              weekendDays: week.weekendDays.includes(day)
                ? week.weekendDays.filter((d) => d !== day)
                : [...week.weekendDays, day],
            })
          }
        />
        <Chips
          label={t('profile.weekStart')}
          options={([6, 0, 1] as const).map((value) => ({
            value,
            label: t(`weekday.long.${value}`),
          }))}
          selected={[week.weekStartsOn]}
          onToggle={(weekStartsOn) => setWeek({ ...week, weekStartsOn })}
        />
        <Chips
          label={t('profile.timezone')}
          options={[
            { value: 'Asia/Dhaka' as const, label: t('profile.dhaka') },
            { value: 'device' as const, label: t('profile.device') },
          ]}
          selected={[week.timezone]}
          onToggle={(timezone) => setWeek({ ...week, timezone })}
        />
        <Button type="submit">{t('common.save')}</Button>
      </form>
    </Page>
  );
}
