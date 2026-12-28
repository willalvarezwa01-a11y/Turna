import { useMemo, useState } from 'react';
import { Calendar, Check, Clock, MapPin, MessageCircle, X } from 'lucide-react';
import { useApp } from '../lib/store';
import type { Appointment, AppViewMode } from '../types';
import {
  buildBusinessDirectChatUrl,
  CATEGORY_LABELS,
  formatCurrency,
  formatHumanDate,
  generateTimeSlots,
  getEffectiveSiteSections,
  getOffsetIsoDate,
  validateBookingForm,
} from '../utils/bookingLogic';
import { SafeImage } from './SafeImage';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  onNavigate: (mode: AppViewMode) => void;
  onOpenConfirmToken: (token: string) => void;
}

export function PublicBookingView({ onNavigate, onOpenConfirmToken }: Props) {
  const {
    data,
    activeTenant,
    createAppointment,
  } = useApp();

  const tenantDb = data.databases[activeTenant.id];
  const sections = useMemo(
    () => getEffectiveSiteSections(activeTenant.visibleSections),
    [activeTenant.visibleSections],
  );
  const businessChatUrl = sections.showWhatsapp
    ? buildBusinessDirectChatUrl(
        activeTenant.whatsappNumber,
        `Hola ${activeTenant.name}, quiero consultar sobre una cita.`,
      )
    : null;
  const activeServices = useMemo(
    () => (tenantDb?.services || []).filter((s) => s.active),
    [tenantDb?.services],
  );
  const activeStaff = useMemo(
    () => (tenantDb?.staff || []).filter((m) => m.active),
    [tenantDb?.staff],
  );
  const activeBanners = useMemo(
    () =>
      sections.showBanners
        ? (activeTenant.banners || []).filter(
            (b) => b.active && (b.title.trim() || b.imageUrl.trim()),
          )
        : [],
    [activeTenant.banners, sections.showBanners],
  );
  const galleryImages = useMemo(
    () =>
      sections.showGallery
        ? (activeTenant.galleryImages || []).filter((url) => url.trim().length > 0)
        : [],
    [activeTenant.galleryImages, sections.showGallery],
  );

  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(() => getOffsetIsoDate(1));
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdReceipt, setCreatedReceipt] = useState<Appointment | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const effectiveService =
    activeServices.find((s) => s.id === selectedServiceId) || activeServices[0] || null;
  const effectiveStaff =
    activeStaff.find((s) => s.id === selectedStaffId) || activeStaff[0] || null;

  const timeSlots = useMemo(
    () => generateTimeSlots(activeTenant.openTime, activeTenant.closeTime, activeTenant.slotMinutes),
    [activeTenant.openTime, activeTenant.closeTime, activeTenant.slotMinutes],
  );

  const bookedSlots = useMemo(() => {
    const taken = new Set<string>();
    for (const appt of tenantDb?.appointments || []) {
      if (
        appt.date === selectedDate &&
        appt.staffId === effectiveStaff?.id &&
        appt.status !== 'cancelled' &&
        appt.status !== 'rejected'
      ) {
        taken.add(appt.time);
      }
    }
    return taken;
  }, [tenantDb?.appointments, selectedDate, effectiveStaff?.id]);

  const effectiveTime =
    selectedTime && timeSlots.includes(selectedTime) && !bookedSlots.has(selectedTime)
      ? selectedTime
      : timeSlots.find((slot) => !bookedSlots.has(slot)) || '';

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const payload = {
      clientName,
      clientPhone,
      serviceId: effectiveService?.id || '',
      staffId: effectiveStaff?.id || '',
      date: selectedDate,
      time: effectiveTime,
      notes,
    };
    const error = validateBookingForm(payload);
    if (error) {
      setFormError(error);
      return;
    }

    setSubmitting(true);
    try {
      const appt = await createAppointment({
        tenantId: activeTenant.id,
        ...payload,
      });
      setCreatedReceipt(appt);
      setClientName('');
      setClientPhone('');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo generar tu cita.');
    } finally {
      setSubmitting(false);
    }
  };

  const dateOptions = useMemo(() => {
    return [0, 1, 2, 3, 4, 5, 6].map((offset) => {
      const iso = getOffsetIsoDate(offset);
      return {
        iso,
        label: offset === 0 ? 'Hoy' : offset === 1 ? 'Mañana' : formatHumanDate(iso),
      };
    });
  }, []);

  const isBannerHero = activeTenant.heroLayout === 'banner';
  const showSideCatalog = sections.showServices || sections.showStaff;

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--tenant-canvas)' }}>
      {/* Clean client-only header — no internal/admin clutter */}
      <header className="sticky top-0 z-30 border-b border-[var(--tenant-border)] bg-[var(--tenant-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-4">
          <a
            href="#reservar"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#141619] whitespace-nowrap shrink-0"
          >
            {activeTenant.logoUrl && (
              <SafeImage
                src={activeTenant.logoUrl}
                alt={`Logotipo de ${activeTenant.name}`}
                className="h-8 w-8 rounded-lg object-cover border border-[var(--tenant-border)]"
              />
            )}
            <span>{activeTenant.name}</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5c6066]" aria-label="Navegación del negocio">
            {sections.showServices && (
              <button
                type="button"
                onClick={() => scrollToSection('servicios')}
                className="hover:text-[#141619] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Servicios
              </button>
            )}
            {sections.showStaff && (
              <button
                type="button"
                onClick={() => scrollToSection('equipo')}
                className="hover:text-[#141619] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Especialistas
              </button>
            )}
            {galleryImages.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToSection('galeria')}
                className="hover:text-[#141619] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Galería
              </button>
            )}
            {businessChatUrl && (
              <a
                href={businessChatUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#141619] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            )}
          </nav>

          <button
            type="button"
            onClick={() => scrollToSection('reservar')}
            className="tenant-btn-primary rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            Agendar cita
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8 md:py-10 space-y-12">
        {!activeTenant.isActive && (
          <div className="rounded-xl border border-[#dc2626]/30 bg-[#fef2f2] p-5 text-sm text-[#991b1b]">
            Este negocio no está recibiendo reservas en este momento.
          </div>
        )}

        {/* 1. FIRST THING: AGENDAR CITA (+ Services & Specialists chosen by business) */}
        <section
          aria-label="Agendar cita"
          className={showSideCatalog ? 'grid gap-8 lg:grid-cols-12 lg:items-start' : 'mx-auto max-w-xl'}
        >
          {/* Booking Form FIRST in DOM & top-left on desktop */}
          <div id="reservar" className={showSideCatalog ? 'lg:col-span-5' : 'w-full'}>
            <div className="card-flat lg:sticky lg:top-24 p-6 md:p-7">
              <div className="flex items-center justify-between border-b border-[var(--tenant-border)] pb-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#141619]">Agendar cita</h1>
                  <p className="mt-0.5 text-xs text-[#5c6066]">
                    {activeTenant.name}
                    {sections.showHours ? ` · ${activeTenant.openTime} – ${activeTenant.closeTime}` : ''}
                  </p>
                </div>
                <Calendar className="h-5 w-5 text-[#5c6066] shrink-0" />
              </div>

              {createdReceipt ? (
                <div className="mt-6 space-y-5">
                  <div className="rounded-lg border border-[#16a34a]/30 bg-[#f0fdf4] p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#14532d]">
                      <Check className="h-4 w-4 shrink-0" />
                      <span>Solicitud enviada</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#166534]">
                      Tu solicitud fue enviada a {activeTenant.name}. Puedes escribirles por WhatsApp o revisar el estado de tu cita aquí abajo.
                    </p>
                  </div>

                  <dl className="divide-y divide-[var(--tenant-border)] border-y border-[var(--tenant-border)] text-sm">
                    <div className="flex justify-between py-2.5">
                      <dt className="text-[#5c6066]">Cliente</dt>
                      <dd className="font-medium text-[#141619]">{createdReceipt.clientName}</dd>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <dt className="text-[#5c6066]">Servicio</dt>
                      <dd className="font-medium text-[#141619]">{createdReceipt.serviceName}</dd>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <dt className="text-[#5c6066]">Especialista</dt>
                      <dd className="font-medium text-[#141619]">{createdReceipt.staffName}</dd>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <dt className="text-[#5c6066]">Fecha y hora</dt>
                      <dd className="font-mono-num font-medium text-[#141619]">
                        {createdReceipt.date} · {createdReceipt.time}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenConfirmToken(createdReceipt.confirmationToken)}
                      className="tenant-btn-primary flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium cursor-pointer"
                    >
                      Ver estado de mi cita
                    </button>
                    {businessChatUrl && (
                      <a
                        href={businessChatUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--tenant-border)] bg-white px-4 py-2.5 text-sm font-medium text-[#141619] hover:border-[#b9b9b2]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        Escribir por WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setCreatedReceipt(null)}
                      className="mt-1 text-xs font-medium text-[#5c6066] hover:text-[#141619] underline underline-offset-4 cursor-pointer"
                    >
                      Agendar otra cita
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleBookingSubmit} className="mt-5 space-y-4" noValidate>
                  {/* Direct service & specialist selectors so booking works standalone too */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="booking-service" className="block text-xs font-medium text-[#141619]">
                        Servicio
                      </label>
                      <select
                        id="booking-service"
                        value={effectiveService?.id || ''}
                        onChange={(e) => setSelectedServiceId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-xs text-[#141619]"
                      >
                        {activeServices.length === 0 ? (
                          <option value="">Sin servicios activos</option>
                        ) : (
                          activeServices.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({formatCurrency(s.price)})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="booking-staff" className="block text-xs font-medium text-[#141619]">
                        Especialista
                      </label>
                      <select
                        id="booking-staff"
                        value={effectiveStaff?.id || ''}
                        onChange={(e) => setSelectedStaffId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-xs text-[#141619]"
                      >
                        {activeStaff.length === 0 ? (
                          <option value="">Sin especialistas activos</option>
                        ) : (
                          activeStaff.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Summary bar */}
                  <div className="rounded-lg bg-[#f6f6f3] px-4 py-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-[#141619] truncate">
                        {effectiveService?.name || 'Selecciona un servicio'}
                      </span>
                      <span className="font-mono-num font-semibold text-[#141619] whitespace-nowrap">
                        {effectiveService ? formatCurrency(effectiveService.price) : '—'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#5c6066]">
                      Con {effectiveStaff?.name || 'especialista por definir'}
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      {effectiveService?.durationMin || 0} min
                    </p>
                  </div>

                  {/* Date selector */}
                  <div>
                    <label htmlFor="booking-date" className="block text-xs font-medium text-[#141619]">
                      Fecha
                    </label>
                    <div className="mt-2 grid grid-cols-4 gap-1.5">
                      {dateOptions.slice(0, 4).map((opt) => (
                        <button
                          key={opt.iso}
                          type="button"
                          onClick={() => setSelectedDate(opt.iso)}
                          className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                            selectedDate === opt.iso
                              ? 'tenant-btn-primary border-transparent'
                              : 'border-[var(--tenant-border)] bg-white text-[#141619] hover:border-[#b9b9b2]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <input
                      id="booking-date"
                      type="date"
                      value={selectedDate}
                      min={getOffsetIsoDate(0)}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="mt-2 w-full rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-sm text-[#141619] tabular-nums"
                    />
                  </div>

                  {/* Time slots */}
                  <div>
                    <span className="flex items-center gap-1.5 text-xs font-medium text-[#141619]">
                      <Clock className="h-3.5 w-3.5 text-[#5c6066]" />
                      Horarios disponibles
                    </span>
                    <div className="mt-2 grid grid-cols-4 gap-1.5 max-h-40 overflow-y-auto pr-1">
                      {timeSlots.map((slot) => {
                        const taken = bookedSlots.has(slot);
                        const active = effectiveTime === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={taken}
                            onClick={() => setSelectedTime(slot)}
                            className={`rounded-md border px-2 py-2 font-mono-num text-xs font-medium transition-colors cursor-pointer ${
                              taken
                                ? 'border-[var(--tenant-border)] bg-[#f1f1ec] text-[#9b9ea3] line-through cursor-not-allowed'
                                : active
                                  ? 'tenant-btn-primary border-transparent'
                                  : 'border-[var(--tenant-border)] bg-white text-[#141619] hover:border-[#b9b9b2]'
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Client details */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="client-name" className="block text-xs font-medium text-[#141619]">
                        Nombre completo
                      </label>
                      <input
                        id="client-name"
                        type="text"
                        required
                        placeholder="Tu nombre"
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-sm text-[#141619]"
                      />
                    </div>
                    <div>
                      <label htmlFor="client-phone" className="block text-xs font-medium text-[#141619]">
                        Tu WhatsApp
                      </label>
                      <input
                        id="client-phone"
                        type="tel"
                        required
                        placeholder="+52 55 1234 5678"
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-sm text-[#141619] tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="client-notes" className="block text-xs font-medium text-[#141619]">
                      Notas (opcional)
                    </label>
                    <input
                      id="client-notes"
                      type="text"
                      maxLength={300}
                      placeholder="Detalles o preferencia para tu cita"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-sm text-[#141619]"
                    />
                  </div>

                  {formError && (
                    <p role="alert" className="rounded-lg border border-[#dc2626]/30 bg-[#fef2f2] px-3 py-2 text-xs text-[#991b1b]">
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !activeTenant.isActive || !effectiveService || !effectiveStaff}
                    className="tenant-btn-primary w-full rounded-lg px-4 py-3 text-sm font-medium cursor-pointer"
                  >
                    {submitting ? 'Enviando solicitud...' : 'Confirmar reserva'}
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Services & Specialists chosen by the business owner */}
          {showSideCatalog && (
            <div className="lg:col-span-7 space-y-10">
              {sections.showServices && (
                <div id="servicios">
                  <div className="flex items-end justify-between border-b border-[var(--tenant-border)] pb-3">
                    <h2 className="font-display text-2xl font-bold tracking-tight text-[#141619]">
                      Servicios
                    </h2>
                    <span className="text-xs text-[#5c6066] tabular-nums">
                      {activeServices.length} disponibles
                    </span>
                  </div>

                  {activeServices.length === 0 ? (
                    <div className="mt-6 rounded-xl border border-dashed border-[var(--tenant-border)] bg-white p-8 text-center">
                      <p className="text-sm text-[#5c6066]">Este negocio aún no tiene servicios activos.</p>
                    </div>
                  ) : (
                    <div className="mt-4 divide-y divide-[var(--tenant-border)] border-b border-[var(--tenant-border)]">
                      {activeServices.map((srv) => {
                        const isSelected = effectiveService?.id === srv.id;
                        return (
                          <button
                            key={srv.id}
                            type="button"
                            onClick={() => setSelectedServiceId(srv.id)}
                            className={`flex w-full items-start justify-between gap-4 px-3 py-4 text-left transition-colors cursor-pointer ${
                              isSelected ? 'tenant-accent-soft' : 'hover:bg-white'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs text-[#5c6066]">
                                <span>{srv.category}</span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{srv.durationMin} min</span>
                                {isSelected && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-medium tenant-accent-text">Seleccionado</span>
                                  </>
                                )}
                              </div>
                              <h3 className="mt-1 text-base font-semibold text-[#141619]">{srv.name}</h3>
                              {srv.description && (
                                <p className="mt-1 text-sm text-[#5c6066] max-w-[54ch]">{srv.description}</p>
                              )}
                            </div>
                            <span className="font-mono-num text-sm font-semibold text-[#141619] whitespace-nowrap shrink-0">
                              {formatCurrency(srv.price)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {sections.showStaff && (
                <div id="equipo">
                  <div className="flex items-end justify-between border-b border-[var(--tenant-border)] pb-3">
                    <h2 className="font-display text-2xl font-bold tracking-tight text-[#141619]">
                      Especialistas
                    </h2>
                    <span className="text-xs text-[#5c6066] tabular-nums">
                      {activeStaff.length} activos
                    </span>
                  </div>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    {activeStaff.map((member) => {
                      const isSelected = effectiveStaff?.id === member.id;
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => setSelectedStaffId(member.id)}
                          className={`flex items-center gap-4 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'tenant-accent-border tenant-accent-soft'
                              : 'border-[var(--tenant-border)] bg-white hover:border-[#b9b9b2]'
                          }`}
                        >
                          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[#e8e8e2]">
                            {member.avatarUrl ? (
                              <SafeImage
                                src={member.avatarUrl}
                                alt={member.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center font-display text-base font-semibold text-[#5c6066]">
                                {member.name
                                  .split(' ')
                                  .slice(0, 2)
                                  .map((p) => p[0])
                                  .join('')}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#141619] truncate">{member.name}</p>
                            <p className="text-xs text-[#5c6066] truncate">{member.role}</p>
                            {member.specialty && (
                              <p className="mt-1 text-xs text-[#5c6066] truncate">{member.specialty}</p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 2. Promotional Banners chosen by the business */}
        {activeBanners.length > 0 && (
          <section className="space-y-4" aria-label="Promociones del negocio">
            {activeBanners.map((banner) => (
              <div
                key={banner.id}
                className="card-flat overflow-hidden grid lg:grid-cols-12 items-stretch"
              >
                {banner.imageUrl && (
                  <div className="lg:col-span-5 aspect-[16/9] lg:aspect-auto lg:min-h-[200px] bg-[#e8e8e2]">
                    <SafeImage
                      src={banner.imageUrl}
                      alt={banner.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
                <div
                  className={`p-6 md:p-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center ${
                    banner.imageUrl ? 'lg:col-span-7' : 'lg:col-span-12'
                  }`}
                >
                  <div className="space-y-1.5">
                    <h2 className="font-display text-xl font-bold text-[#141619]">
                      {banner.title}
                    </h2>
                    {banner.subtitle && (
                      <p className="text-sm text-[#5c6066] max-w-[56ch] leading-relaxed">
                        {banner.subtitle}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => scrollToSection('reservar')}
                    className="tenant-btn-primary rounded-lg px-4 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {banner.ctaLabel || 'Reservar ahora'}
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* 3. Custom Business Portada / Hero (only if chosen by owner) */}
        {sections.showHero && (
          isBannerHero ? (
            <section className="relative overflow-hidden rounded-2xl border border-[var(--tenant-border)] bg-[#141619] min-h-[340px] lg:min-h-[400px] flex items-end">
              <SafeImage
                src={activeTenant.heroImageUrl}
                alt={`Portada de ${activeTenant.name}`}
                className="absolute inset-0 h-full w-full object-cover"
                fallbackTitle={activeTenant.name}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/20" />
              <div className="relative z-10 w-full p-6 sm:p-10 text-white flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl">
                  <p className="text-xs font-medium text-white/80">
                    {CATEGORY_LABELS[activeTenant.category] || 'Estudio'}
                    <span aria-hidden="true" className="mx-2">·</span>
                    {activeTenant.city}
                  </p>
                  <h2 className="mt-2 font-display text-[clamp(1.75rem,3vw,2.6rem)] font-bold leading-[1.1] tracking-tight text-white">
                    {activeTenant.tagline}
                  </h2>
                  <p className="mt-3 max-w-[52ch] text-sm leading-relaxed text-white/85">
                    {activeTenant.welcomeMessage}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/85">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>{activeTenant.address}</span>
                    </span>
                    {sections.showHours && (
                      <span className="inline-flex items-center gap-1.5 font-mono-num">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>{activeTenant.openTime} – {activeTenant.closeTime}</span>
                      </span>
                    )}
                    {businessChatUrl && (
                      <a
                        href={businessChatUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-white underline underline-offset-4"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>WhatsApp · {activeTenant.whatsappNumber}</span>
                      </a>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToSection('reservar')}
                  className="tenant-btn-primary rounded-lg border border-white/25 px-5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Agendar ahora
                </button>
              </div>
            </section>
          ) : (
            <section className="grid gap-8 lg:grid-cols-12 lg:items-stretch card-flat p-6 md:p-8">
              <div className="flex flex-col justify-between lg:col-span-5">
                <div>
                  <p className="text-xs font-medium text-[#5c6066]">
                    {CATEGORY_LABELS[activeTenant.category] || 'Estudio'}
                    <span aria-hidden="true" className="mx-2">·</span>
                    {activeTenant.city}
                  </p>
                  <h2 className="mt-3 font-display text-[clamp(1.65rem,2.8vw,2.35rem)] font-bold leading-[1.12] tracking-tight text-[#141619]">
                    {activeTenant.tagline}
                  </h2>
                  <p className="mt-4 max-w-[46ch] text-sm leading-relaxed text-[#5c6066]">
                    {activeTenant.welcomeMessage}
                  </p>
                </div>

                <div className="mt-8 space-y-2 text-xs text-[#5c6066]">
                  <p className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span>{activeTenant.address}</span>
                  </p>
                  {sections.showHours && (
                    <p className="flex items-center gap-1.5 font-mono-num">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>Horario: {activeTenant.openTime} – {activeTenant.closeTime}</span>
                    </p>
                  )}
                  {businessChatUrl && (
                    <div>
                      <a
                        href={businessChatUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-[#141619] underline underline-offset-4"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>WhatsApp · {activeTenant.whatsappNumber}</span>
                      </a>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="overflow-hidden rounded-xl border border-[var(--tenant-border)] bg-[#e8e8e2] aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[300px]">
                  <SafeImage
                    src={activeTenant.heroImageUrl}
                    alt={`Interior de ${activeTenant.name}`}
                    className="h-full w-full object-cover"
                    fallbackTitle={activeTenant.name}
                  />
                </div>
              </div>
            </section>
          )
        )}

        {/* 4. Custom Photo Gallery chosen by the business */}
        {galleryImages.length > 0 && (
          <section id="galeria">
            <div className="flex items-end justify-between border-b border-[var(--tenant-border)] pb-3">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#141619]">
                Galería
              </h2>
              <span className="text-xs text-[#5c6066] tabular-nums">
                {galleryImages.length} fotos
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={`gal-${idx}`}
                  type="button"
                  onClick={() => setLightboxImage(imgUrl)}
                  aria-label={`Ampliar foto ${idx + 1} de ${activeTenant.name}`}
                  className="overflow-hidden rounded-xl border border-[var(--tenant-border)] bg-[#e8e8e2] aspect-[4/3] hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <SafeImage
                    src={imgUrl}
                    alt={`Trabajo o interior ${idx + 1} de ${activeTenant.name}`}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Bottom Bar: Business info + Entry to Owner's Business Admin Panel AT THE VERY BOTTOM */}
      <footer className="mt-16 border-t border-[var(--tenant-border)] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-[#5c6066] sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            {activeTenant.logoUrl && (
              <SafeImage
                src={activeTenant.logoUrl}
                alt={activeTenant.name}
                className="h-6 w-6 rounded object-cover border border-[var(--tenant-border)]"
              />
            )}
            <p>
              {activeTenant.name} · {activeTenant.address}
              {sections.showHours ? ` · ${activeTenant.openTime}–${activeTenant.closeTime}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <PWAInstallButton variant="subtle" />
            <button
              type="button"
              onClick={() => onNavigate('business_admin')}
              className="rounded-lg border border-[var(--tenant-border)] bg-[#f6f6f3] px-3.5 py-2 text-xs font-medium text-[#141619] hover:border-[#181a1d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Entrar al panel de mi negocio
            </button>
          </div>
        </div>
      </footer>

      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada de galería"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative max-w-3xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Cerrar imagen"
              className="absolute -top-10 right-0 rounded-lg bg-white/90 p-1.5 text-[#141619] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <SafeImage
              src={lightboxImage}
              alt={`Foto ampliada de ${activeTenant.name}`}
              className="w-full max-h-[80vh] rounded-xl object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
