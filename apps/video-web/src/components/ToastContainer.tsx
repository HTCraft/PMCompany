import { useEffect, useState } from 'react';
import { onToast, ToastOptions, ToastVariant } from '../lib/toast';

interface Item extends ToastOptions {
  id: string;
}

const BG: Record<ToastVariant, string> = {
  success: 'text-bg-success',
  danger: 'text-bg-danger',
  warning: 'text-bg-warning',
  info: 'text-bg-info',
  primary: 'text-bg-primary',
};

export function ToastContainer() {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    const off = onToast((t) => {
      setItems((prev) => [...prev, t]);
      const delay = t.delay ?? 5000;
      setTimeout(() => {
        setItems((prev) => prev.filter((x) => x.id !== t.id));
      }, delay);
    });
    return off;
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="toast-container position-fixed top-0 end-0 p-3" style={{ zIndex: 1080 }}>
      {items.map((t) => (
        <div
          key={t.id}
          className={`toast show mb-2 ${t.variant ? BG[t.variant] : ''}`}
          role="alert"
        >
          <div className="toast-header">
            <strong className="me-auto">{t.title}</strong>
            <button
              type="button"
              className="btn-close"
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
            />
          </div>
          {t.body && <div className="toast-body">{t.body}</div>}
        </div>
      ))}
    </div>
  );
}