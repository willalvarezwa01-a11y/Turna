import { useState } from 'react';
import { Check, CreditCard, Landmark, X } from 'lucide-react';
import { useApp } from '../lib/store';
import type { PaymentMethod, Plan } from '../types';
import { formatCurrency } from '../utils/bookingLogic';

interface Props {
  tenantId: string;
  tenantName: string;
  initialPlanId: string;
  onClose: () => void;
}

export function PaymentCheckoutModal({ tenantId, tenantName, initialPlanId, onClose }: Props) {
  const { data, integrations, processCheckoutPayment } = useApp();
  const [selectedPlanId, setSelectedPlanId] = useState(initialPlanId);
  const [method, setMethod] = useState<PaymentMethod>(
    integrations.stripeLive ? 'stripe_card' : 'sandbox_card',
  );
  const [cardLast4, setCardLast4] = useState('4242');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    reference: string;
    status: string;
    speiClabe?: string;
    checkoutUrl?: string;
  } | null>(null);

  const selectedPlan: Plan | undefined =
    data.plans.find((p) => p.id === selectedPlanId) || data.plans[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    setError(null);
    setProcessing(true);
    try {
      const result = await processCheckoutPayment({
        tenantId,
        planId: selectedPlan.id,
        method,
      });
      setReceipt(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al procesar el pago.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--tenant-border)] bg-white p-6 md:p-7">
        <div className="flex items-start justify-between border-b border-[var(--tenant-border)] pb-4">
          <div>
            <h2 id="checkout-title" className="font-display text-xl font-bold text-[#141619]">
              Suscripción y pago
            </h2>
            <p className="mt-0.5 text-xs text-[#5c6066]">
              {tenantName} · Renovación mensual automática de licencia
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de pago"
            className="rounded-md p-1 text-[#5c6066] hover:bg-[#f1f1ec] hover:text-[#141619] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {receipt ? (
          <div className="mt-6 space-y-4">
            <div
              className={`rounded-lg border p-4 ${
                receipt.status === 'paid'
                  ? 'border-[#16a34a]/30 bg-[#f0fdf4] text-[#14532d]'
                  : 'border-[#d97706]/30 bg-[#fffbeb] text-[#92400e]'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Check className="h-4 w-4 shrink-0" />
                <span>
                  {receipt.status === 'paid'
                    ? 'Pago acreditado y licencia renovada'
                    : 'Referencia de pago generada'}
                </span>
              </div>
              <p className="mt-1 font-mono-num text-xs">Referencia: {receipt.reference}</p>
              {receipt.speiClabe && (
                <p className="mt-2 font-mono-num text-xs">
                  CLABE SPEI: <span className="font-semibold">{receipt.speiClabe}</span>
                </p>
              )}
              {receipt.checkoutUrl && (
                <a
                  href={receipt.checkoutUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-block text-xs font-semibold underline underline-offset-4"
                >
                  Continuar en Stripe Checkout
                </a>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="tenant-btn-primary w-full rounded-lg px-4 py-2.5 text-sm font-medium cursor-pointer"
            >
              Listo
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div>
              <span className="block text-xs font-medium text-[#141619]">Selecciona un plan</span>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {data.plans.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPlanId(p.id)}
                    className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                      selectedPlanId === p.id
                        ? 'tenant-accent-border tenant-accent-soft'
                        : 'border-[var(--tenant-border)] bg-white hover:border-[#b9b9b2]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#141619]">{p.name}</p>
                    <p className="mt-1 font-mono-num text-sm font-bold text-[#141619]">
                      {formatCurrency(p.monthlyPrice, p.currency)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#5c6066] tabular-nums">
                      Hasta {p.maxStaff} esp.
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#141619]">Método de pago</span>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMethod(integrations.stripeLive ? 'stripe_card' : 'sandbox_card')}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-medium cursor-pointer ${
                    method === 'stripe_card' || method === 'sandbox_card'
                      ? 'tenant-accent-border tenant-accent-soft text-[#141619]'
                      : 'border-[var(--tenant-border)] text-[#5c6066]'
                  }`}
                >
                  <CreditCard className="h-4 w-4 shrink-0" />
                  <span>{integrations.stripeLive ? 'Tarjeta (Stripe)' : 'Tarjeta (Integrado)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('spei_transfer')}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-medium cursor-pointer ${
                    method === 'spei_transfer'
                      ? 'tenant-accent-border tenant-accent-soft text-[#141619]'
                      : 'border-[var(--tenant-border)] text-[#5c6066]'
                  }`}
                >
                  <Landmark className="h-4 w-4 shrink-0" />
                  <span>Transferencia SPEI</span>
                </button>
              </div>
            </div>

            {(method === 'sandbox_card' || method === 'stripe_card') && !integrations.stripeLive && (
              <div className="rounded-lg border border-[var(--tenant-border)] bg-[#f6f6f3] p-4">
                <label htmlFor="sandbox-card" className="block text-xs font-medium text-[#141619]">
                  Últimos 4 dígitos (simulación de pasarela)
                </label>
                <input
                  id="sandbox-card"
                  type="text"
                  maxLength={4}
                  value={cardLast4}
                  onChange={(e) => setCardLast4(e.target.value.replace(/[^\d]/g, ''))}
                  className="mt-1.5 w-28 rounded-md border border-[var(--tenant-border)] bg-white px-3 py-1.5 font-mono-num text-sm text-[#141619]"
                />
                <p className="mt-1.5 text-[11px] text-[#5c6066]">
                  Activa cobros reales configurando STRIPE_SECRET_KEY en el servidor.
                </p>
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-lg border border-[#dc2626]/30 bg-[#fef2f2] px-3 py-2 text-xs text-[#991b1b]">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between border-t border-[var(--tenant-border)] pt-4">
              <div>
                <p className="text-xs text-[#5c6066]">Total mensual</p>
                <p className="font-mono-num text-lg font-bold text-[#141619]">
                  {selectedPlan ? formatCurrency(selectedPlan.monthlyPrice, selectedPlan.currency) : '—'}
                </p>
              </div>
              <button
                type="submit"
                disabled={processing}
                className="tenant-btn-primary rounded-lg px-5 py-2.5 text-sm font-medium cursor-pointer"
              >
                {processing ? 'Procesando...' : method === 'spei_transfer' ? 'Generar CLABE SPEI' : 'Confirmar pago'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
