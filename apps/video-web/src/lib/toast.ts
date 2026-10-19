export type ToastVariant = 'success' | 'danger' | 'warning' | 'info' | 'primary';

export interface ToastOptions {
  title: string;
  body?: string;
  variant?: ToastVariant;
  delay?: number;
}

type ToastListener = (opts: ToastOptions & { id: string }) => void;

const listeners = new Set<ToastListener>();

export function onToast(cb: ToastListener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function showToast(opts: ToastOptions): void {
  const id = Math.random().toString(36).slice(2);
  const payload = { ...opts, id };
  for (const cb of listeners) {
    try { cb(payload); } catch (e) { console.warn('toast listener:', e); }
  }
}