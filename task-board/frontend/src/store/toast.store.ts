import { create } from 'zustand';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
  durationMs: number;
}

export interface AddToastInput {
  variant?: ToastVariant;
  title: string;
  description?: string;
  durationMs?: number;
}

interface ToastState {
  toasts: ToastItem[];
  addToast: (input: AddToastInput) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

const MAX_TOASTS = 4;
const timers = new Map<string, ReturnType<typeof setTimeout>>();
let counter = 0;

function clearTimer(id: string) {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
}

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],

  addToast: (input) => {
    const variant: ToastVariant = input.variant ?? 'info';
    const durationMs =
      input.durationMs ?? (variant === 'error' || variant === 'warning' ? 5000 : 3200);
    const id = `toast-${++counter}-${Date.now()}`;

    const item: ToastItem = {
      id,
      variant,
      title: input.title,
      description: input.description,
      durationMs,
    };

    const current = get().toasts;
    const evicted = current.length >= MAX_TOASTS ? current.slice(0, current.length - MAX_TOASTS + 1) : [];
    for (const old of evicted) {
      clearTimer(old.id);
    }

    set({
      toasts: [...current.slice(-(MAX_TOASTS - 1)), item],
    });

    if (durationMs > 0 && typeof window !== 'undefined') {
      const timer = setTimeout(() => {
        get().dismissToast(id);
      }, durationMs);
      timers.set(id, timer);
    }

    return id;
  },

  dismissToast: (id) => {
    clearTimer(id);
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  clearToasts: () => {
    for (const id of timers.keys()) {
      clearTimer(id);
    }
    set({ toasts: [] });
  },
}));

/** Imperative helper so Zustand stores and async utilities can trigger toasts outside React components. */
export const toast = {
  success: (title: string, description?: string, durationMs?: number) =>
    useToastStore.getState().addToast({ variant: 'success', title, description, durationMs }),
  error: (title: string, description?: string, durationMs?: number) =>
    useToastStore.getState().addToast({ variant: 'error', title, description, durationMs }),
  info: (title: string, description?: string, durationMs?: number) =>
    useToastStore.getState().addToast({ variant: 'info', title, description, durationMs }),
  warning: (title: string, description?: string, durationMs?: number) =>
    useToastStore.getState().addToast({ variant: 'warning', title, description, durationMs }),
  dismiss: (id: string) => useToastStore.getState().dismissToast(id),
};
