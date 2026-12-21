import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon, type IconName } from './Icon';
import { Card } from './ui';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 font-bold">{title}</h2>
      <Card className="flex flex-col divide-y divide-line px-4 py-0 *:py-3">{children}</Card>
    </section>
  );
}

interface RowProps {
  icon: IconName;
  label: string;
  hint?: string;
}

function RowBody({ icon, label, hint }: RowProps) {
  return (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint text-link">
        <Icon name={icon} className="size-5" />
      </span>
      <span className="flex-1 text-left">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <Icon name="next" className="size-5 text-muted" />
    </>
  );
}

const rowClass = 'flex min-h-12 w-full items-center gap-3';

export function Row({ to, ...props }: RowProps & { to: string }) {
  return (
    <Link to={to} className={rowClass}>
      <RowBody {...props} />
    </Link>
  );
}

export function RowButton({ onClick, ...props }: RowProps & { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={rowClass}>
      <RowBody {...props} />
    </button>
  );
}

/** A row that opens the file picker. */
export function RowFile({
  accept,
  onFile,
  ...props
}: RowProps & { accept: string; onFile: (file: File) => void }) {
  return (
    <label
      className={`${rowClass} cursor-pointer focus-within:outline-2 focus-within:outline-link`}
    >
      <RowBody {...props} />
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Lets the same file be picked again after an error.
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
    </label>
  );
}
