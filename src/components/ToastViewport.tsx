import { useEffect } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { useAppStore } from '../lib/store';

export function ToastViewport() {
  const toast = useAppStore((state) => state.toast);
  const dismiss = useAppStore((state) => state.dismissToast);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => dismiss(toast.id), toast.kind === 'error' ? 6500 : 4200);
    return () => window.clearTimeout(id);
  }, [toast, dismiss]);

  if (!toast) return null;
  const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? AlertTriangle : Info;

  return (
    <div className="toast-viewport" aria-live="polite" aria-atomic="true">
      <div key={toast.id} className={`toast toast--${toast.kind}`} role="status">
        <Icon size={16} aria-hidden="true" />
        <span style={{ minWidth: 0 }}>{toast.message}</span>
        <button
          type="button"
          className="toast__close"
          onClick={() => dismiss(toast.id)}
          aria-label="Dismiss notification"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
