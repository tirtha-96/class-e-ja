import {
  isTime,
  splitGroups,
  weekTypeFor,
  type DraftEntry,
  type DraftExam,
  type DraftField,
  type Profile,
} from '@class-e-ja/core';

/** What a master routine is divided by. */
export const SPLITS = ['section', 'group', 'shift'] as const;
export type Split = (typeof SPLITS)[number];
export type Filter = Partial<Record<Split, string>>;

const normal = (value: string) => value.trim().toLowerCase();

/** The different sections, groups or shifts in a scan. One or none means there is no choice. */
export function splitValues(entries: (DraftEntry | DraftExam)[], split: Split): string[] {
  const values = new Map(
    entries.flatMap((entry) =>
      splitGroups(entry[split] ?? '').map((value): [string, string] => [normal(value), value]),
    ),
  );
  return values.size > 1 ? [...values.values()].sort() : [];
}

/** Classes for the chosen section. A class without one is for everybody; "B1/B2" is for both. */
export function applyFilter<T extends DraftEntry | DraftExam>(entries: T[], filter: Filter): T[] {
  return entries.filter((entry) =>
    SPLITS.every((split) => {
      const [wanted, own] = [filter[split], entry[split]];
      return !wanted || !own || splitGroups(own).map(normal).includes(normal(wanted));
    }),
  );
}

/** Starts with the section from the student's own profile, if the scan has it. */
export function initialFilter(entries: (DraftEntry | DraftExam)[], profile: Filter): Filter {
  return Object.fromEntries(
    SPLITS.flatMap((split) => {
      const own = profile[split];
      const match = own && splitValues(entries, split).find((v) => normal(v) === normal(own));
      return match ? [[split, match]] : [];
    }),
  );
}

/** The two groups that take turns in a class, or undefined for a normal class. */
export function turnsOf(entry: DraftEntry): [string, string] | undefined {
  const [first, second, ...more] = splitGroups(entry.group ?? '');
  return first && second && more.length === 0 ? [first, second] : undefined;
}

/**
 * Sets the weeks of classes shared by two groups. "B1/B2" and "B2/B1" are opposite weeks, so one
 * answer is enough for all of them: does the group printed first have its turn this week?
 */
export function assignTurns(
  entries: DraftEntry[],
  group: string,
  firstThisWeek: boolean,
  profile: Profile,
  today: string,
): DraftEntry[] {
  return entries.map((entry) => {
    const turns = turnsOf(entry);
    if (!turns) return entry;
    const isFirst = normal(turns[0]) === normal(group);
    return { ...entry, weekType: weekTypeFor(profile, today, isFirst === firstThisWeek) };
  });
}

/**
 * Changes one entry. The edited fields are no longer in doubt. A time set for a numbered period
 * also fills the other classes in that period, so it has to be entered only once.
 */
export function editEntry(
  entries: DraftEntry[],
  id: string,
  changes: Partial<DraftEntry>,
): DraftEntry[] {
  const edited = entries.find((entry) => entry.id === id);
  if (!edited) return entries;
  const fields = Object.keys(changes) as DraftField[];
  const settled = (list: DraftField[] | undefined) =>
    list?.filter((field) => !fields.includes(field)) ?? [];
  return entries.map((entry) => {
    if (entry.id === id) {
      return {
        ...entry,
        ...changes,
        disputed: settled(entry.disputed),
        repeated: settled(entry.repeated),
      };
    }
    if (edited.period === undefined || entry.period !== edited.period) return entry;
    const result = { ...entry };
    for (const field of ['start', 'end'] as const) {
      const time = changes[field];
      if (time && !isTime(entry[field] ?? '')) result[field] = time;
    }
    return result;
  });
}
