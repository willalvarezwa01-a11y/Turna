import { X } from 'lucide-react';
import { useApp } from '../lib/store';

export function ToastStack() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm"
      aria-live="polite"
      aria-label="Notificaciones"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm transition-opacity ${
            t.tone === 'error'
              ? 'border-[#dc2626]/30 bg-[#fef2f2] text-[#991b1b]'
              : t.tone === 'info'
                ? 'border-[#d4d4cf] bg-white text-[#141619]'
                : 'border-[#16a34a]/30 bg-[#f0fdf4] text-[#14532d]'
          }`}
        >
          <span className="leading-snug">{t.text}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Cerrar notificación"
            className="shrink-0 opacity-60 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
