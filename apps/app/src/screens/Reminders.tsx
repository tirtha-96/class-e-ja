import { addDays, dateInZone, zoneOf } from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { Button, Card, Chips, Field, Page, Switch } from '../components/ui';
import { apply, useRoutine, useSettings } from '../data/store';
import { useFormat } from '../lib/format';
import { deviceZone } from '../lib/time';
import { showToast } from '../lib/toast';
import { ClassEJaNative, isNative } from '../native/plugin';
import { setNativeStatus, useNativeStatus } from '../native/sync';

/** Phones that stop background apps unless the user allows them, with their own tips. */
const BRANDS: [RegExp, string][] = [
  [/xiaomi|redmi|poco/, 'xiaomi'],
  [/oppo|realme|oneplus/, 'oppo'],
  [/vivo|iqoo/, 'vivo'],
  [/huawei|honor/, 'huawei'],
  [/infinix|tecno|itel/, 'transsion'],
  [/samsung/, 'samsung'],
];

/** How long a test notification may take before we call it blocked. */
const TEST_WAIT = 25_000;

type StepState = 'done' | 'needed' | 'optional';

interface StepProps {
  state: StepState;
  title: string;
  text: string;
  action: string;
  onAction: () => void;
}

/** One thing Android has to allow. Finished steps shrink to a single line. */
function Step({ state, title, text, action, onAction }: StepProps) {
  const done = state === 'done';
  return (
    <li className="flex gap-3 py-4">
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-full ${done ? 'bg-accent text-white' : state === 'needed' ? 'bg-amber-tint text-amber' : 'bg-tint text-link'}`}
      >
        <Icon
          name={done ? 'check' : state === 'needed' ? 'alert' : 'settings'}
          className="size-5"
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3 pt-0.5">
        <h2 className="font-semibold">{title}</h2>
        {!done && (
          <>
            <p className="-mt-2 whitespace-pre-line text-muted">{text}</p>
            <Button
              variant={state === 'needed' ? 'primary' : 'secondary'}
              className="self-start"
              onClick={onAction}
            >
              {action}
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

function Setup() {
  const { t } = useTranslation();
  const status = useNativeStatus((state) => state.status);
  const [testFailed, setTestFailed] = useState(false);
  if (!isNative) {
    return (
      <section className="rounded-[20px] bg-amber-tint p-4 text-amber">
        <h2 className="font-bold">{t('reminders.webTitle')}</h2>
        <p className="mt-1">{t('reminders.webText')}</p>
      </section>
    );
  }
  if (!status) return null;
  const brand = BRANDS.find(([pattern]) => pattern.test(status.manufacturer))?.[1];
  const popups = status.notifications && !status.silenced;
  const test = async (alarm: boolean) => {
    const sentAt = Date.now();
    setTestFailed(false);
    await ClassEJaNative.sendTest({
      alarm,
      title: t(alarm ? 'alerts.testAlarmTitle' : 'alerts.testTitle'),
      body: t('alerts.testBody'),
    });
    showToast(t('alerts.testSent'));
    // When the exact path is allowed, the test goes through the alarm, so its arrival is measurable.
    if (!status.exactAlarms) return;
    setTimeout(() => {
      void ClassEJaNative.getStatus().then((now) => {
        setNativeStatus(now);
        setTestFailed(now.testShownAt < sentAt);
      });
    }, TEST_WAIT);
  };
  const blocked = status.missed > 0 || testFailed;
  return (
    <Card className="px-4 py-0">
      <ul className="divide-y divide-line">
        <Step
          state={popups ? 'done' : 'needed'}
          title={t(popups ? 'reminders.popupsOn' : 'reminders.blockedTitle')}
          text={t(status.silenced ? 'reminders.silencedText' : 'reminders.blockedText')}
          action={t('reminders.allow')}
          onAction={() =>
            void (status.notifications
              ? ClassEJaNative.openChannelSettings()
              : ClassEJaNative.requestNotifications().then(setNativeStatus))
          }
        />
        <Step
          state={status.exactAlarms ? 'done' : 'needed'}
          title={t(status.exactAlarms ? 'reminders.exactOn' : 'reminders.exactTitle')}
          text={t('alerts.exactText')}
          action={t('reminders.openSettings')}
          onAction={() => void ClassEJaNative.openExactAlarmSettings()}
        />
        {blocked && (
          <li className="flex flex-col gap-3 py-4">
            <h2 className="flex items-center gap-2 font-bold text-red">
              <Icon name="alert" />
              {t(testFailed ? 'reminders.testFailed' : 'reminders.missedTitle', {
                n: status.missed,
                count: status.missed,
              })}
            </h2>
            <p className="text-muted">{t('reminders.missedText')}</p>
            {status.missed > 0 && (
              <Button
                variant="secondary"
                className="self-start"
                onClick={() => void ClassEJaNative.clearMissed().then(setNativeStatus)}
              >
                {t('reminders.missedFixed')}
              </Button>
            )}
          </li>
        )}
        <Step
          state={
            status.autostart === false || blocked
              ? 'needed'
              : status.batteryUnrestricted || status.autostart
                ? 'done'
                : 'optional'
          }
          title={t(
            status.autostart === false
              ? 'battery.autostartOff'
              : status.batteryUnrestricted
                ? 'battery.on'
                : 'battery.title',
          )}
          text={t(`battery.${brand ?? 'general'}`)}
          action={t('reminders.openSettings')}
          onAction={() => void ClassEJaNative.openBackgroundSettings()}
        />
        {popups && (
          <li className="flex flex-col gap-3 py-4">
            <p className="text-muted">{t('alerts.testText')}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className="px-2" onClick={() => void test(false)}>
                {t('alerts.notify')}
              </Button>
              <Button variant="secondary" className="px-2" onClick={() => void test(true)}>
                {t('alerts.alarm')}
              </Button>
            </div>
          </li>
        )}
      </ul>
    </Card>
  );
}

export default function Reminders() {
  const { t } = useTranslation();
  const format = useFormat();
  const { profile } = useRoutine();
  const {
    reminderMinutesBefore,
    reminderStyle,
    startNotification,
    firstClassAlarm,
    vacationUntil,
  } = useSettings();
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
      <Setup />
      <Card className="flex flex-col gap-5">
        <Chips
          label={t('reminders.before')}
          options={minutes([0, 5, 10, 15, 30], reminderMinutesBefore)}
          selected={[reminderMinutesBefore]}
          onToggle={(value) => void apply({ settings: { reminderMinutesBefore: value } })}
        />
        {reminderMinutesBefore > 0 && (
          <Chips
            label={t('alerts.style')}
            options={(['notify', 'alarm'] as const).map((value) => ({
              value,
              label: t(`alerts.${value}`),
            }))}
            selected={[reminderStyle]}
            onToggle={(value) => void apply({ settings: { reminderStyle: value } })}
          />
        )}
      </Card>
      <Card>
        <Switch
          label={t('reminders.start')}
          hint={t('reminders.startHint')}
          checked={startNotification}
          onChange={(on) => void apply({ settings: { startNotification: on } })}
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
