import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Icon, type IconName } from './Icon';

const variants = {
  primary: 'bg-accent text-white active:bg-indigo-700',
  secondary: 'border border-line bg-card text-ink',
  ghost: 'text-link',
  danger: 'border border-line bg-card text-red',
};

const buttonClass = (variant: keyof typeof variants) =>
  `inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl px-5 font-semibold transition duration-150 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 ${variants[variant]}`;

type Variant = { variant?: keyof typeof variants };

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<'button'> & Variant) {
  return <button type="button" className={`${buttonClass(variant)} ${className}`} {...props} />;
}

export function LinkButton({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<typeof Link> & Variant) {
  return <Link className={`${buttonClass(variant)} ${className}`} {...props} />;
}

export function Card({ className = '', ...props }: ComponentProps<'section'>) {
  return (
    <section className={`rounded-[20px] border border-line bg-card p-4 ${className}`} {...props} />
  );
}

export function IconLink({ to, icon, label }: { to: string; icon: IconName; label: string }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className="grid size-12 shrink-0 place-items-center rounded-2xl text-link"
    >
      <Icon name={icon} />
    </Link>
  );
}

interface PageProps {
  title: string;
  /** Shows a back button. The value is where to go when there is no history. */
  back?: string;
  action?: ReactNode;
  children: ReactNode;
}

export function Page({ title, back, action, children }: PageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const goBack = () => {
    const { idx } = (window.history.state ?? {}) as { idx?: number };
    void (idx ? navigate(-1) : navigate(back ?? '/', { replace: true }));
  };
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-32">
      <header className="flex min-h-12 items-center gap-1">
        {back !== undefined && (
          <button
            type="button"
            onClick={goBack}
            aria-label={t('common.back')}
            className="-ml-3 grid size-12 shrink-0 place-items-center rounded-2xl"
          >
            <Icon name="back" />
          </button>
        )}
        <h1 className="min-w-0 flex-1 truncate text-[1.75rem] leading-tight font-bold">{title}</h1>
        {action}
      </header>
      {children}
    </main>
  );
}

export function Field({
  label,
  hint,
  error,
  ...props
}: ComponentProps<'input'> & { label: string; hint?: string; error?: string | undefined }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-semibold">{label}</span>
      <input
        autoComplete="off"
        maxLength={200}
        aria-invalid={Boolean(error)}
        className="min-h-12 w-full rounded-2xl border border-line bg-card px-4 text-base aria-invalid:border-red"
        {...props}
      />
      {error && <span className="text-sm text-red">{error}</span>}
      {hint && !error && <span className="text-sm text-muted">{hint}</span>}
    </label>
  );
}

export function TextArea({
  label,
  hint,
  ...props
}: ComponentProps<'textarea'> & { label: string; hint?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-semibold">{label}</span>
      <textarea
        rows={8}
        className="w-full rounded-2xl border border-line bg-card px-4 py-3 text-base"
        {...props}
      />
      {hint && <span className="text-sm text-muted">{hint}</span>}
    </label>
  );
}

interface ChipsProps<T> {
  label: string;
  options: readonly { value: T; label: string }[];
  selected: readonly T[];
  onToggle: (value: T) => void;
  hideLabel?: boolean;
}

/** A row of toggle buttons. The caller decides whether one or many can be on. */
export function Chips<T extends string | number>({
  label,
  options,
  selected,
  onToggle,
  hideLabel,
}: ChipsProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      {!hideLabel && <span className="text-sm font-semibold">{label}</span>}
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected.includes(option.value)}
            onClick={() => onToggle(option.value)}
            className="min-h-12 min-w-12 rounded-2xl border border-line bg-card px-4 font-medium transition-colors duration-200 aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-white"
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface SwitchProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Switch({ label, hint, checked, onChange }: SwitchProps) {
  return (
    <label className="flex min-h-12 items-center gap-4">
      <span className="flex-1">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="h-7 w-12 shrink-0 rounded-full bg-stone-400 p-1 transition-colors duration-200 peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-link after:block after:size-5 after:rounded-full after:bg-white after:transition-transform after:duration-200 peer-checked:after:translate-x-5 dark:bg-stone-600"
      />
    </label>
  );
}

interface EmptyProps {
  icon: IconName;
  title: string;
  text: string;
  children?: ReactNode;
}

export function Empty({ icon, title, text, children }: EmptyProps) {
  return (
    <Card className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-tint text-link">
        <Icon name={icon} />
      </span>
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="text-muted">{text}</p>
      {children}
    </Card>
  );
}

export function Skeleton() {
  return (
    <div aria-busy className="mx-auto flex w-full max-w-xl animate-pulse flex-col gap-4 p-4 pt-8">
      <div className="h-8 w-1/2 rounded-2xl bg-line" />
      <div className="h-40 rounded-[20px] bg-line" />
      <div className="h-20 rounded-[20px] bg-line" />
      <div className="h-20 rounded-[20px] bg-line" />
    </div>
  );
}
