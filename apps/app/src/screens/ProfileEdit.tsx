import { INSTITUTION_TYPES, weekOrder, type Profile } from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
import { Icon } from '../components/Icon';
import { Button, Card, Chips, Field, Page, Switch } from '../components/ui';
import { profileName, toForm, toProfile } from '../data/profiles';
import { activeProfile, apply, getData, removeProfileChanges, useApp } from '../data/store';
import { showToast } from '../lib/toast';

function Form({ profile }: { profile: Profile }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isOnly = useApp((state) => state.data.profiles.length === 1);
  const [form, setForm] = useState(() => ({ ...toForm(profile), name: profileName(t, profile) }));
  const [reminds, setReminds] = useState(!profile.remindersOff);
  const [week, setWeek] = useState(() => ({
    weekStartsOn: profile.weekStartsOn,
    weekendDays: profile.weekendDays,
    timezone: profile.timezone,
  }));
  const set = (changes: Partial<typeof form>) => setForm((old) => ({ ...old, ...changes }));

  const save = async () => {
    const { remindersOff: _old, ...edited } = toProfile(form, t('profile.defaultName'), profile);
    const next: Profile = { ...edited, ...week, ...(reminds ? {} : { remindersOff: true }) };
    showToast(t('profile.saved'), await apply({ put: { profiles: [next] } }));
    void navigate(-1);
  };

  const remove = async () => {
    const data = getData();
    const next = data.profiles.find(({ id }) => id !== profile.id);
    const undo = await apply({
      remove: removeProfileChanges(profile.id, true),
      ...(activeProfile(data)?.id === profile.id
        ? { settings: { activeProfileId: next?.id } }
        : {}),
    });
    showToast(t('routines.deleted'), undo);
    void navigate('/routines', { replace: true });
  };

  return (
    <Page title={t('profile.edit')} back="/routines">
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
        <Card>
          <Switch
            label={t('routines.reminders')}
            hint={t('routines.remindersHint')}
            checked={reminds}
            onChange={setReminds}
          />
        </Card>
        <div className="flex flex-col gap-2">
          <Button type="submit">{t('common.save')}</Button>
          {!isOnly && (
            <Button variant="danger" onClick={() => void remove()}>
              <Icon name="trash" />
              {t('routines.delete')}
            </Button>
          )}
        </div>
      </form>
    </Page>
  );
}

export default function ProfileEdit() {
  const { id } = useParams();
  const profile = useApp((state) => state.data.profiles.find((row) => row.id === id));
  return profile ? <Form key={id} profile={profile} /> : <Navigate to="/routines" replace />;
}
