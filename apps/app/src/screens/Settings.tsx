import { LANGUAGES } from '@class-e-ja/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon, type IconName } from '../components/Icon';
import { Card, Chips, Page, Switch } from '../components/ui';
import { apply, useApp, useRoutine, useSettings } from '../data/store';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 font-bold">{title}</h2>
      <Card className="flex flex-col gap-4">{children}</Card>
    </section>
  );
}

function Row({ to, icon, label }: { to: string; icon: IconName; label: string }) {
  return (
    <Link to={to} className="flex min-h-12 items-center gap-3">
      <Icon name={icon} className="size-6 text-link" />
      <span className="flex-1 font-medium">{label}</span>
      <Icon name="next" className="size-5 text-muted" />
    </Link>
  );
}

export default function Settings() {
  const { t } = useTranslation();
  const settings = useSettings();
  const { profile } = useRoutine();
  const profiles = useApp((state) => state.data.profiles);

  return (
    <Page title={t('nav.settings')}>
      <Section title={t('settings.routine')}>
        {profiles.length > 1 && (
          <Chips
            label={t('settings.active')}
            options={profiles.map(({ id, name }) => ({ value: id, label: name }))}
            selected={[profile.id]}
            onToggle={(activeProfileId) => void apply({ settings: { activeProfileId } })}
          />
        )}
        <Row to="/profile" icon="user" label={t('settings.editProfile', { name: profile.name })} />
      </Section>
      <Section title={t('settings.look')}>
        <Chips
          label={t('language.label')}
          options={LANGUAGES.map((value) => ({ value, label: t(`language.${value}`) }))}
          selected={[settings.language]}
          onToggle={(language) => void apply({ settings: { language } })}
        />
        {settings.language === 'bn' && (
          <Switch
            label={t('settings.numerals')}
            checked={settings.banglaNumerals}
            onChange={(banglaNumerals) => void apply({ settings: { banglaNumerals } })}
          />
        )}
        <Chips
          label={t('settings.theme')}
          options={(['system', 'light', 'dark'] as const).map((value) => ({
            value,
            label: t(`theme.${value}`),
          }))}
          selected={[settings.theme]}
          onToggle={(theme) => void apply({ settings: { theme } })}
        />
      </Section>
    </Page>
  );
}
