import { useEffect, useRef, type ReactNode } from 'react';

interface SheetProps {
  open: boolean;
  /** Id of the heading inside. */
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}

/** A panel from the bottom of the screen. Escape, the back button and a tap outside close it. */
export function Sheet({ open, labelledBy, onClose, children }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // Only the space around the panel is the dialog itself.
        if (event.target === event.currentTarget) onClose();
      }}
      className="sheet mx-auto mt-auto mb-0 w-full max-w-xl rounded-t-[2rem] bg-card text-ink"
    >
      <div className="flex max-h-[85dvh] flex-col gap-5 overflow-y-auto p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {open && children}
      </div>
    </dialog>
  );
}
