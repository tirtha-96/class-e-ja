import { addDays, dateInZone, zoneOf } from '@class-e-ja/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { Button, Card, Chips, Field, Page, Switch } from '../components/ui';
import { apply, useRoutine, useSettings } from '../data/store';
import { useFormat } from '../lib/format';
import { deviceZone } from '../lib/time';
import { ClassEJaNative, isNative } from '../native/plugin';
import { setNativeStatus, useNativeStatus } from '../native/sync';

/** Phones that stop background apps unless the user allows them, with their own tips. */
const BRANDS: [RegExp, string][] = [
  [/xiaomi|redmi|poco/, 'xiaomi'],
  [/oppo|realme|oneplus/, 'oppo'],
  [/vivo|iqoo/, 'vivo'],
  [/samsung/, 'samsung'],
];

function Notice({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-amber-tint p-4 text-amber">
      <h2 className="flex items-center gap-2 font-bold">
        <Icon name="alert" />
        {title}
      </h2>
      <p>{text}</p>
      {children}
    </section>
  );
}

function Permissions() {
  const { t } = useTranslation();
  const status = useNativeStatus((state) => state.status);
  if (!isNative) return <Notice title={t('reminders.webTitle')} text={t('reminders.webText')} />;
  if (!status) return null;
  const brand = BRANDS.find(([pattern]) => pattern.test(status.manufacturer))?.[1];
  return (
    <>
      {!status.notifications && (
        <Notice title={t('reminders.blockedTitle')} text={t('reminders.blockedText')}>
          <Button onClick={() => void ClassEJaNative.requestNotifications().then(setNativeStatus)}>
            {t('reminders.allow')}
          </Button>
        </Notice>
      )}
      {status.notifications && !status.exactAlarms && (
        <Notice title={t('reminders.exactTitle')} text={t('reminders.exactText')}>
          <Button onClick={() => void ClassEJaNative.openExactAlarmSettings()}>
            {t('reminders.openSettings')}
          </Button>
        </Notice>
      )}
      {!status.batteryUnrestricted && (
        <Card>
          <details>
            <summary className="flex min-h-12 items-center gap-2 font-semibold">
              <Icon name="bell" className="size-6 text-link" />
              {t('battery.title')}
            </summary>
            <div className="flex flex-col gap-3 pt-2">
              <p className="text-muted">{t('battery.text')}</p>
              <p className="whitespace-pre-line">{t(`battery.${brand ?? 'general'}`)}</p>
              <Button variant="secondary" onClick={() => void ClassEJaNative.openAppSettings()}>
                {t('reminders.openSettings')}
              </Button>
            </div>
          </details>
        </Card>
      )}
    </>
  );
}

export default function Reminders() {
  const { t } = useTranslation();
  const format = useFormat();
  const { profile } = useRoutine();
  const { reminderMinutesBefore, firstClassAlarm, vacationUntil } = useSettings();
  const today = dateInZone(new Date(), zoneOf(profile, deviceZone()));
  const onVacation = vacationUntil !== undefined && vacationUntil > today;

  const minutes = (values: number[], current: number) =>
    [...new Set([...values, current])]
      .sort((a, b) => a - b)
      .map((value) => ({
        value,
        label: value === 0 ? t('reminders.off') : format.duration(value),
      }));

  return (
    <Page title={t('reminders.title')} back="/settings">
      <Permissions />
      <Card>
        <Chips
          label={t('reminders.before')}
          options={minutes([0, 5, 10, 15, 30], reminderMinutesBefore)}
          selected={[reminderMinutesBefore]}
          onToggle={(value) => void apply({ settings: { reminderMinutesBefore: value } })}
        />
      </Card>
      <Card className="flex flex-col gap-4">
        <Switch
          label={t('reminders.firstClass')}
          hint={t('reminders.firstClassHint')}
          checked={firstClassAlarm.enabled}
          onChange={(enabled) =>
            void apply({ settings: { firstClassAlarm: { ...firstClassAlarm, enabled } } })
          }
        />
        {firstClassAlarm.enabled && (
          <Chips
            label={t('reminders.firstClassBefore')}
            options={minutes([30, 60, 90, 120], firstClassAlarm.minutesBefore)}
            selected={[firstClassAlarm.minutesBefore]}
            onToggle={(minutesBefore) =>
              void apply({ settings: { firstClassAlarm: { ...firstClassAlarm, minutesBefore } } })
            }
          />
        )}
      </Card>
      <Card className="flex flex-col gap-4">
        <Switch
          label={t('vacation.label')}
          hint={t('vacation.hint')}
          checked={onVacation}
          onChange={(on) =>
            void apply({ settings: { vacationUntil: on ? addDays(today, 7) : undefined } })
          }
        />
        {onVacation && (
          <Field
            type="date"
            label={t('vacation.resume')}
            hint={format.date(vacationUntil)}
            min={addDays(today, 1)}
            value={vacationUntil}
            onChange={(event) => {
              const date = event.target.value;
              if (date > today) void apply({ settings: { vacationUntil: date } });
            }}
          />
        )}
      </Card>
    </Page>
  );
}
