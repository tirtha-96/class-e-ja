import { useTranslation } from 'react-i18next';
import { canScan } from '../scan/api';
import { Icon, type IconName } from './Icon';

interface Method {
  to: string;
  icon: IconName;
  key: string;
}

/** Ways to fill an empty routine. */
// eslint-disable-next-line react-refresh/only-export-components
export const ROUTINE_METHODS: Method[] = [
  ...(canScan
    ? [
        { to: '/scan', icon: 'scan' as const, key: 'onboarding.scan' },
        { to: '/scan?text', icon: 'text' as const, key: 'onboarding.text' },
      ]
    : []),
  { to: '/class/new', icon: 'edit', key: 'onboarding.manual' },
  { to: '/i', icon: 'share', key: 'onboarding.import' },
];

/** Things to add to a routine that already exists. */
// eslint-disable-next-line react-refresh/only-export-components
export const ADD_METHODS: Method[] = [
  { to: '/class/new', icon: 'courses', key: 'add.class' },
  { to: '/exam/new', icon: 'exam', key: 'add.exam' },
  ...ROUTINE_METHODS.filter(({ to }) => to.startsWith('/scan')),
  { to: '/routines/new', icon: 'layers', key: 'add.routine' },
];

export function Methods({ methods, onPick }: { methods: Method[]; onPick: (to: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      {methods.map(({ to, icon, key }) => (
        <button
          key={key}
          type="button"
          onClick={() => onPick(to)}
          className="flex min-h-18 items-center gap-4 rounded-[20px] border border-line bg-card p-3 text-left transition-transform duration-150 active:scale-[0.985]"
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-tint text-link">
            <Icon name={icon} />
          </span>
          <span>
            <span className="block font-bold">{t(key)}</span>
            <span className="block text-sm text-muted">{t(`${key}Hint`)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
