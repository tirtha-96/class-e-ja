import type { InstitutionType, Profile } from '@class-e-ja/core';
import { newId } from './store';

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
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}
