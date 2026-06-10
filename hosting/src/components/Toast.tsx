import { useEffect } from 'react';
import { useUI } from '../context';

export function Toast() {
  const { toast, clearToast } = useUI();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(clearToast, 4000);
    return () => clearTimeout(timer);
  }, [toast, clearToast]);

  if (!toast) return null;

  const typeClass = {
    info: 'toast--info',
    success: 'toast--success',
    warning: 'toast--warning',
    error: 'toast--error',
  }[toast.type];

  return (
    <div className="toast-container" aria-live="polite" aria-atomic="true">
      <div className={`toast ${typeClass}`} role="status">
        <span className="toast-message">{toast.message}</span>
        <button
          type="button"
          className="toast-close"
          onClick={clearToast}
          aria-label="Fechar notificação"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
