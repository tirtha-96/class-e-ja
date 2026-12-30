import { LANGUAGES } from '@class-e-ja/core';
import { useTranslation } from 'react-i18next';
import { Row, RowButton, Section } from '../components/rows';
import { Chips, Page, Switch } from '../components/ui';
import { profileName } from '../data/profiles';
import { apply, useApp, useRoutine, useSettings } from '../data/store';
import { useFormat } from '../lib/format';
import { showToast } from '../lib/toast';
import { ClassEJaNative, isNative } from '../native/plugin';
import { useNativeStatus } from '../native/sync';
import { canScan } from '../scan/api';

export default function Settings() {
  const { t } = useTranslation();
  const settings = useSettings();
  const { profile } = useRoutine();
  const count = useApp((state) => state.data.profiles.length);
  const format = useFormat();
  const status = useNativeStatus((state) => state.status);

  const addWidget = async () => {
    const { asked } = await ClassEJaNative.addWidget();
    if (!asked) showToast(t('widget.manual'));
  };

  return (
    <Page title={t('nav.settings')}>
      <Section title={t('settings.routine')}>
        <Row
          to="/routines"
          icon="layers"
          label={profileName(t, profile)}
          hint={t('routines.settingsHint', { n: format.num(count), count })}
        />
        {canScan && <Row to="/scan" icon="scan" label={t('settings.scan')} />}
        <Row to="/share" icon="share" label={t('settings.share')} />
        <Row to="/i" icon="download" label={t('settings.import')} />
      </Section>
      <Section title={t('reminders.title')}>
        <Row to="/reminders" icon="bell" label={t('settings.reminders')} />
        {status && !status.hasWidget && (
          <RowButton
            icon="today"
            label={t('widget.add')}
            hint={t('widget.hint')}
            onClick={() => void addWidget()}
          />
        )}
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
      {isNative && (
        <Section title={t('update.title')}>
          <Row to="/update" icon="download" label={t('update.check')} />
        </Section>
      )}
      <Section title={t('data.title')}>
        <Row to="/data" icon="settings" label={t('settings.data')} />
        <Row to="/privacy" icon="user" label={t('privacy.title')} />
      </Section>
    </Page>
  );
}
