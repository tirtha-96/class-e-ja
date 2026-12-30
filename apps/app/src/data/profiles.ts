import type { InstitutionType, Profile } from '@class-e-ja/core';
import type { TFunction } from 'i18next';
import bn from '../i18n/bn.json';
import en from '../i18n/en.json';
import { createFormat } from '../lib/format';
import { getData, newId } from './store';

export interface ProfileForm {
  name: string;
  institutionType: InstitutionType;
  institutionName: string;
  section: string;
  group: string;
  shift: string;
}

export function toForm(profile?: Profile): ProfileForm {
  return {
    name: profile?.name ?? '',
    institutionType: profile?.institutionType ?? 'university',
    institutionName: profile?.institutionName ?? '',
    section: profile?.section ?? '',
    group: profile?.group ?? '',
    shift: profile?.shift ?? '',
  };
}

const DEFAULT_NAME = new RegExp(
  `^(?:${bn.profile.defaultName}|${en.profile.defaultName})( [\\d০-৯]+)?$`,
);

/** A routine the student never named has a name in the current language, not the first one. */
export function profileName(t: TFunction, { name }: Pick<Profile, 'name'>): string {
  const match = DEFAULT_NAME.exec(name);
  if (!match) return name;
  const base = t('profile.defaultName');
  const language = base === bn.profile.defaultName ? 'bn' : 'en';
  const { num } = createFormat(t, language, getData().settings.banglaNumerals);
  return `${base}${num(match[1] ?? '')}`;
}

/** "My routine", or "My routine 2" when that is taken in either language. */
export function freeName(t: TFunction, profiles: Profile[]): string {
  const taken = new Set(profiles.map((profile) => profileName(t, profile)));
  const base = t('profile.defaultName');
  let name = base;
  for (let n = 2; taken.has(name); n++) name = profileName(t, { name: `${base} ${n}` });
  return name;
}

/** Builds a profile with Bangladesh defaults, or updates `existing`. */
export function toProfile(form: ProfileForm, fallbackName: string, existing?: Profile): Profile {
  const now = new Date().toISOString();
  const text = Object.fromEntries(
    (['institutionName', 'section', 'group', 'shift'] as const)
      .map((key) => [key, form[key].trim()])
      .filter(([, value]) => value),
  );
  return {
    id: existing?.id ?? newId(),
    name: form.name.trim() || form.institutionName.trim() || fallbackName,
    institutionType: form.institutionType,
    ...text,
    weekMode: existing?.weekMode ?? 'single',
    ...(existing?.weekAnchorDate ? { weekAnchorDate: existing.weekAnchorDate } : {}),
    weekStartsOn: existing?.weekStartsOn ?? 6,
    weekendDays: existing?.weekendDays ?? [5],
    timezone: existing?.timezone ?? 'Asia/Dhaka',
    ...(existing?.remindersOff ? { remindersOff: true } : {}),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}
