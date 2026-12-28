import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Monitor,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { isNativeApp } from '../lib/notifications';

interface PWAInstallButtonProps {
  variant?: 'solid' | 'outline' | 'subtle';
  className?: string;
  label?: string;
  iosLabel?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'outline',
  className = '',
  label = 'Instalar app',
  iosLabel = 'Instalar app',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState<'ios' | 'chrome' | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Never show inside an already-installed standalone PWA or the native Android APK
  if (isInstalled || isNativeApp()) {
    return null;
  }

  const baseClasses =
    variant === 'solid'
      ? 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#181a1d] px-3.5 py-2 text-xs font-medium text-[#f6f6f3] transition-colors hover:bg-[#2a2d33] cursor-pointer whitespace-nowrap'
      : variant === 'subtle'
      ? 'inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#5c6066] underline-offset-4 transition-colors hover:text-[#181a1d] hover:underline cursor-pointer whitespace-nowrap'
      : 'inline-flex items-center justify-center gap-2 rounded-lg border border-[#d9d9d2] bg-white px-3.5 py-2 text-xs font-medium text-[#181a1d] transition-colors hover:border-[#181a1d] hover:bg-[#f6f6f3] cursor-pointer whitespace-nowrap';

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setShowGuide(isIOS ? 'ios' : 'chrome');
      }
      return;
    }
    setShowGuide(isIOS ? 'ios' : 'chrome');
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`${baseClasses} ${className}`.trim()}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{isIOS ? iosLabel : label}</span>
      </button>

      {showGuide === 'ios' && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={() => setShowGuide(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#e5e5df] bg-[#fcfcfa] p-5 text-left shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h3
                  id="ios-install-title"
                  className="text-base font-semibold text-[#181a1d]"
                >
                  Instalar Turna en tu iPhone o iPad
                </h3>
                <p className="mt-1 text-xs text-[#5c6066]">
                  Ábrela como app desde tu pantalla de inicio.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(null)}
                className="rounded-lg p-1 text-[#5c6066] transition-colors hover:bg-[#eeeee8] hover:text-[#181a1d] cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="space-y-3 py-2 text-sm text-[#181a1d]">
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#181a1d] text-xs font-semibold text-[#f6f6f3]">
                  1
                </span>
                <span className="pt-0.5 leading-snug">
                  Toca el botón{' '}
                  <Share className="inline h-4 w-4 align-text-bottom text-[#181a1d]" />{' '}
                  <strong>Compartir</strong> en la barra inferior de Safari.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#181a1d] text-xs font-semibold text-[#f6f6f3]">
                  2
                </span>
                <span className="pt-0.5 leading-snug">
                  Desliza y elige{' '}
                  <PlusSquare className="inline h-4 w-4 align-text-bottom text-[#181a1d]" />{' '}
                  <strong>Añadir a pantalla de inicio</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#181a1d] text-xs font-semibold text-[#f6f6f3]">
                  3
                </span>
                <span className="pt-0.5 leading-snug">
                  Pulsa <strong>Añadir</strong> en la esquina superior derecha.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowGuide(null)}
              className="mt-4 w-full rounded-lg bg-[#181a1d] py-2.5 text-sm font-medium text-[#f6f6f3] transition-colors hover:bg-[#2a2d33] cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {showGuide === 'chrome' && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="chrome-install-title"
          onClick={() => setShowGuide(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#e5e5df] bg-[#fcfcfa] p-5 text-left shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h3
                  id="chrome-install-title"
                  className="text-base font-semibold text-[#181a1d]"
                >
                  Instalar Turna en Chrome
                </h3>
                <p className="mt-1 text-xs text-[#5c6066]">
                  Úsala en ventana propia y con acceso rápido desde tu dispositivo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(null)}
                className="rounded-lg p-1 text-[#5c6066] transition-colors hover:bg-[#eeeee8] hover:text-[#181a1d] cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 py-2 text-sm text-[#181a1d]">
              <div className="rounded-xl border border-[#e5e5df] bg-white p-3.5">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#5c6066]">
                  <Monitor className="h-3.5 w-3.5" />
                  <span>En computadora</span>
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#181a1d]">
                  En la barra de direcciones de Chrome haz clic en el ícono de{' '}
                  <strong>Instalar</strong> o abre el menú{' '}
                  <MoreVertical className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  → <strong>Enviar, guardar y compartir</strong> →{' '}
                  <strong>Instalar página como aplicación</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-[#e5e5df] bg-white p-3.5">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#5c6066]">
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>En celular Android</span>
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#181a1d]">
                  Toca el menú{' '}
                  <MoreVertical className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  en la esquina superior derecha de Chrome y elige{' '}
                  <strong>Instalar aplicación</strong> o{' '}
                  <strong>Añadir a pantalla de inicio</strong>.
                </p>
              </div>

              {currentUrl && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#e5e5df] bg-[#f6f6f3] px-3 py-2">
                  <span className="truncate text-[11px] text-[#5c6066]">{currentUrl}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#d9d9d2] bg-white px-2.5 py-1 text-[11px] font-medium text-[#181a1d] hover:border-[#181a1d] cursor-pointer"
                  >
                    {copiedUrl ? <Check className="h-3 w-3 text-[#16a34a]" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedUrl ? 'Copiado' : 'Copiar link'}</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(null)}
              className="mt-4 w-full rounded-lg bg-[#181a1d] py-2.5 text-sm font-medium text-[#f6f6f3] transition-colors hover:bg-[#2a2d33] cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
