import { useState } from 'react';
import { ArrowLeft, CheckCircle2, MessageCircle } from 'lucide-react';
import { useApp } from '../lib/store';
import {
  buildBusinessDirectChatUrl,
  formatCurrency,
  formatHumanDate,
} from '../utils/bookingLogic';

interface Props {
  token: string;
  onBack: () => void;
}

export function ClientConfirmView({ token, onBack }: Props) {
  const { findAppointmentByToken, confirmAppointmentByToken } = useApp();
  const match = findAppointmentByToken(token);
  const [confirmedNow, setConfirmedNow] = useState(false);

  if (!match) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f6f3] p-6">
        <div className="card-flat w-full max-w-md p-8 text-center">
          <h1 className="font-display text-xl font-bold text-[#141619]">Enlace no encontrado</h1>
          <p className="mt-2 text-sm text-[#5c6066]">
            No localizamos ninguna cita asociada a este código de confirmación.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="tenant-btn-primary mt-6 rounded-lg px-5 py-2.5 text-sm font-medium cursor-pointer"
          >
            Volver al portal
          </button>
        </div>
      </div>
    );
  }

  const { tenant, appointment } = match;
  const isConfirmed = appointment.whatsappConfirmedByClient || confirmedNow;
  const businessChatUrl = buildBusinessDirectChatUrl(
    tenant.whatsappNumber,
    `Hola ${tenant.name}, confirmo mi cita de ${appointment.serviceName} (${appointment.date} ${appointment.time}).`,
  );

  const handleConfirm = () => {
    confirmAppointmentByToken(token);
    setConfirmedNow(true);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f6f3] p-6">
      <div className="card-flat w-full max-w-lg p-8">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5c6066] hover:text-[#141619] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver a {tenant.name}
        </button>

        <div className="mt-6">
          <p className="text-xs font-medium text-[#5c6066]">
            Confirmación de asistencia · {tenant.name}
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold text-[#141619]">
            {isConfirmed ? 'Tu lugar está confirmado' : '¿Confirmas tu cita de mañana?'}
          </h1>
          <p className="mt-2 text-sm text-[#5c6066]">
            {isConfirmed
              ? 'Avisamos directamente al equipo del negocio para que te esperen a tiempo.'
              : 'Confirma con un toque para mantener tu espacio reservado sin demoras.'}
          </p>
        </div>

        <dl className="mt-6 divide-y divide-[var(--tenant-border)] border-y border-[var(--tenant-border)] text-sm">
          <div className="flex justify-between py-3">
            <dt className="text-[#5c6066]">Cliente</dt>
            <dd className="font-medium text-[#141619]">{appointment.clientName}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-[#5c6066]">Servicio</dt>
            <dd className="font-medium text-[#141619]">{appointment.serviceName}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-[#5c6066]">Especialista</dt>
            <dd className="font-medium text-[#141619]">{appointment.staffName}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-[#5c6066]">Fecha y hora</dt>
            <dd className="font-mono-num font-medium text-[#141619]">
              {formatHumanDate(appointment.date)} · {appointment.time}
            </dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-[#5c6066]">Dirección</dt>
            <dd className="text-right font-medium text-[#141619] max-w-[240px]">{tenant.address}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-[#5c6066]">Precio estimado</dt>
            <dd className="font-mono-num font-semibold text-[#141619]">
              {formatCurrency(appointment.price)}
            </dd>
          </div>
        </dl>

        {isConfirmed ? (
          <div className="mt-6 flex items-center gap-3 rounded-lg border border-[#16a34a]/30 bg-[#f0fdf4] px-4 py-3 text-sm text-[#14532d]">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>Asistencia confirmada. ¡Te esperamos en {tenant.name}!</span>
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleConfirm}
              className="tenant-btn-primary flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium cursor-pointer"
            >
              <MessageCircle className="h-4 w-4" />
              Confirmar mi asistencia
            </button>
          </div>
        )}

        {businessChatUrl && (
          <a
            href={businessChatUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--tenant-border)] bg-white px-4 py-2.5 text-xs font-medium text-[#141619] hover:border-[#b9b9b2]"
          >
            <MessageCircle className="h-3.5 w-3.5 shrink-0" />
            Escribir directo al WhatsApp de {tenant.name} ({tenant.whatsappNumber})
          </a>
        )}
      </div>
    </div>
  );
}
