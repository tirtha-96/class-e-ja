import { create } from 'zustand';
import { apply, type Changes } from '../data/store';

interface Toast {
  id: number;
  message: string;
  undo?: () => void;
}

export const useToast = create<{ toast: Toast | undefined }>(() => ({ toast: undefined }));

let timer: ReturnType<typeof setTimeout> | undefined;

export function hideToast(): void {
  clearTimeout(timer);
  useToast.setState({ toast: undefined });
}

/** Shows a short message. Pass the result of `apply` to offer an undo button. */
export function showToast(message: string, undo?: Changes): void {
  hideToast();
  const toast: Toast = { id: Date.now(), message };
  if (undo) {
    toast.undo = () => {
      hideToast();
      void apply(undo);
    };
  }
  useToast.setState({ toast });
  timer = setTimeout(hideToast, undo ? 6000 : 3000);
}
