import { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, MessageCircle, ShieldCheck } from 'lucide-react';
import { useApp } from '../lib/store';
import {
  CATEGORY_LABELS,
  formatCurrency,
  isValidPhoneInput,
  renderWhatsAppMessage,
} from '../utils/bookingLogic';
import { SafeImage } from './SafeImage';
import { PWAInstallButton } from './PWAInstallButton';
import { HERO_IMAGES } from '../data/seedData';

interface Props {
  onOpenBooking: (tenantId: string) => void;
  onOpenBusinessAdmin: (tenantId: string) => void;
  onOpenLicenses: () => void;
  onOpenPromo?: () => void;
}

type PreviewTab = 'cliente' | 'whatsapp' | 'dueno';

export function PortalHubView({ onOpenBooking, onOpenBusinessAdmin, onOpenLicenses, onOpenPromo }: Props) {
  const { data, notify } = useApp();
  const [previewTab, setPreviewTab] = useState<PreviewTab>('whatsapp');

  // Lead / Activation request state
  const [leadName, setLeadName] = useState('');
  const [leadBusiness, setLeadBusiness] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadPlanId, setLeadPlanId] = useState(data.plans[1]?.id || 'profesional');
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadSubmitted, setLeadSubmitted] = useState<{
    name: string;
    business: string;
    phone: string;
    planName: string;
  } | null>(null);

  const featuredTenant = data.tenants[0];
  const sampleWaPreview = useMemo(() => {
    if (!featuredTenant) return '';
    return renderWhatsAppMessage(featuredTenant.whatsappReminderTemplate, {
      cliente: 'Carlos Mendoza',
      negocio: featuredTenant.name,
      servicio: 'Corte Clásico & Fade',
      especialista: 'Diego Herrera',
      fecha: 'Mañana',
      hora: '11:30',
      linkConfirmacion: 'turna.app/confirmar/cita',
    });
  }, [featuredTenant]);

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError(null);
    if (leadName.trim().length < 2) {
      setLeadError('Ingresa tu nombre para poder contactarte.');
      return;
    }
    if (leadBusiness.trim().length < 2) {
      setLeadError('Ingresa el nombre de tu barbería, estética o estudio.');
      return;
    }
    if (!isValidPhoneInput(leadPhone)) {
      setLeadError('Ingresa un número de WhatsApp válido de al menos 10 dígitos.');
      return;
    }
    const chosenPlan = data.plans.find((p) => p.id === leadPlanId) || data.plans[0];
    setLeadSubmitted({
      name: leadName.trim(),
      business: leadBusiness.trim(),
      phone: leadPhone.trim(),
      planName: chosenPlan?.name || 'Profesional',
    });
    notify('Solicitud recibida. Preparamos tu espacio de prueba.');
  };

  return (
    <div className="min-h-screen bg-[#f6f6f3] text-[#141619]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#e3e3de] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#inicio"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg font-bold tracking-tight text-[#141619] whitespace-nowrap shrink-0"
          >
            Turna
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5c6066]" aria-label="Navegación principal">
            <button
              type="button"
              onClick={() => scrollTo('como-funciona')}
              className="hover:text-[#141619] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cómo funciona
            </button>
            <button
              type="button"
              onClick={() => scrollTo('confianza')}
              className="hover:text-[#141619] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Beneficios
            </button>
            <button
              type="button"
              onClick={() => scrollTo('demos')}
              className="hover:text-[#141619] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Demo en vivo
            </button>
            <button
              type="button"
              onClick={() => scrollTo('planes')}
              className="hover:text-[#141619] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Planes
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="outline" className="py-2" />
            <button
              type="button"
              onClick={() => scrollTo('demos')}
              className="rounded-lg bg-[#181a1d] px-4 py-2 text-sm font-medium text-white hover:bg-[#2c3036] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Probar demo
            </button>
          </div>
        </div>
      </header>

      <main id="inicio" className="mx-auto max-w-6xl px-6 py-10 md:py-16">
        {/* 1. HERO SPLIT */}
        <section className="grid gap-8 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="text-xs font-medium text-[#5c6066]">
                Barberías
                <span aria-hidden="true" className="mx-2">·</span>
                Estéticas
                <span aria-hidden="true" className="mx-2">·</span>
                Estudios de uñas
              </p>
              <h1 className="mt-3 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.06] tracking-tight text-[#141619]">
                Menos citas perdidas y una agenda profesional para tu negocio.
              </h1>
              <p className="mt-5 max-w-[50ch] text-[15px] leading-relaxed text-[#5c6066]">
                Tus clientes reservan desde un enlace propio con tus colores, servicios y especialistas. Tú apruebas cada cita y tienes el mensaje de WhatsApp listo para enviar con un toque.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => scrollTo('demos')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#181a1d] px-5 py-3 text-sm font-medium text-white hover:bg-[#2c3036] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Probar demo en vivo</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTo('solicitar')}
                  className="rounded-lg border border-[#e3e3de] bg-white px-5 py-3 text-sm font-medium text-[#141619] hover:border-[#b9b9b2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Solicitar mi portal
                </button>
              </div>
            </div>

            <p className="mt-10 text-xs text-[#5c6066]">
              Sin instalaciones ni apps para tus clientes · Cada negocio opera con su propia agenda privada
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-xl border border-[#e3e3de] bg-[#e8e8e2] aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[400px]">
              <SafeImage
                src={HERO_IMAGES.barberia}
                alt="Salón moderno y barbería atendiendo clientes con cita previa"
                className="h-full w-full object-cover"
                fallbackTitle="Turna · Agenda para estudios y barberías"
              />
            </div>
          </div>
        </section>

        {/* 2. QUANTITATIVE TRUST STRIP */}
        <section
          aria-label="Beneficios principales"
          className="mt-10 grid grid-cols-2 divide-y divide-[#e3e3de] overflow-hidden rounded-xl border border-[#e3e3de] bg-white md:grid-cols-4 md:divide-x md:divide-y-0"
        >
          <div className="p-5">
            <p className="font-mono-num text-xl font-bold text-[#141619]">1 clic</p>
            <p className="mt-1 text-xs leading-relaxed text-[#5c6066]">
              Mensaje de WhatsApp listo para abrir y enviar desde tu número
            </p>
          </div>
          <div className="p-5">
            <p className="font-mono-num text-xl font-bold text-[#141619]">100 % tuyo</p>
            <p className="mt-1 text-xs leading-relaxed text-[#5c6066]">
              Tu logotipo, tus colores, tus precios y enlace único para Instagram
            </p>
          </div>
          <div className="p-5">
            <p className="font-mono-num text-xl font-bold text-[#141619]">Aprobación</p>
            <p className="mt-1 text-xs leading-relaxed text-[#5c6066]">
              Ninguna cita queda confirmada sin que tú o tu recepción la aprueben
            </p>
          </div>
          <div className="p-5">
            <p className="font-mono-num text-xl font-bold text-[#141619]">0 % comisión</p>
            <p className="mt-1 text-xs leading-relaxed text-[#5c6066]">
              Cobra tus servicios directo en tu local con renta mensual fija
            </p>
          </div>
        </section>

        {/* 3. MECHANISM + INTERACTIVE FLOW PREVIEW */}
        <section id="como-funciona" className="mt-20">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#141619]">
              Así trabaja Turna en tu negocio cada día
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#5c6066]">
              Todo el flujo está pensado para ahorrarte tiempo al redactar mensajes y evitar que un cliente falte sin avisar.
            </p>
          </div>

          <div className="mt-10 grid gap-8 lg:grid-cols-12 lg:items-start">
            {/* Editorial numbered steps */}
            <div className="lg:col-span-6 divide-y divide-[#e3e3de] border-y border-[#e3e3de]">
              <div className="py-6">
                <p className="font-mono-num text-xs font-medium text-[#5c6066]">01. Reserva en segundos</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#141619]">
                  Tu cliente elige servicio, especialista y horario real
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5c6066]">
                  Pegas tu enlace en tu perfil de Instagram, WhatsApp o Google Maps. Tus clientes ven exactamente los espacios libres sin llamarte ni esperar respuesta.
                </p>
              </div>

              <div className="py-6">
                <p className="font-mono-num text-xs font-medium text-[#5c6066]">02. Control total del dueño</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#141619]">
                  Tú revisas y apruebas cada cita antes de apartar el lugar
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5c6066]">
                  Cada solicitud entra a tu panel exclusivo como pendiente. Con un clic la apruebas, la reasignas o la rechazas si necesitas espacio para trabajos largos.
                </p>
              </div>

              <div className="py-6">
                <p className="font-mono-num text-xs font-medium text-[#5c6066]">03. WhatsApp listo en un toque</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#141619]">
                  Envía recordatorios claros desde tu propio WhatsApp
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5c6066]">
                  El panel te arma el mensaje con nombre, fecha, servicio y enlace para confirmar. Solo das clic en abrir WhatsApp, revisas y lo mandas.
                </p>
              </div>
            </div>

            {/* Interactive Live Experience Preview */}
            <div className="card-flat lg:col-span-6 p-6 md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e3e3de] pb-4">
                <div>
                  <h3 className="font-display text-base font-bold text-[#141619]">
                    Vista previa interactiva
                  </h3>
                  <p className="text-xs text-[#5c6066]">Explora cómo lo ven tus clientes y tú</p>
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-[#f6f6f3] p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('cliente')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      previewTab === 'cliente' ? 'bg-white text-[#141619] shadow-sm' : 'text-[#5c6066] hover:text-[#141619]'
                    }`}
                  >
                    Cliente
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('whatsapp')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      previewTab === 'whatsapp' ? 'bg-white text-[#141619] shadow-sm' : 'text-[#5c6066] hover:text-[#141619]'
                    }`}
                  >
                    WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('dueno')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      previewTab === 'dueno' ? 'bg-white text-[#141619] shadow-sm' : 'text-[#5c6066] hover:text-[#141619]'
                    }`}
                  >
                    Tu panel
                  </button>
                </div>
              </div>

              {previewTab === 'whatsapp' && (
                <div className="mt-5 space-y-4">
                  <div className="rounded-xl bg-[#f1efe9] p-5">
                    <div className="flex items-center justify-between text-xs text-[#5c6066]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#141619]">
                        <MessageCircle className="h-3.5 w-3.5 text-[#16a34a]" />
                        Mensaje listo para enviar por WhatsApp
                      </span>
                      <span className="font-mono-num">11:30</span>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-[#141619]">{sampleWaPreview}</p>
                  </div>
                  <p className="text-xs leading-relaxed text-[#5c6066]">
                    Abres el chat con el mensaje ya escrito o lo copias en un clic. Cuando tu cliente toca el enlace, confirma su asistencia y tu agenda queda actualizada.
                  </p>
                </div>
              )}

              {previewTab === 'cliente' && (
                <div className="mt-5 space-y-4">
                  <div className="divide-y divide-[#e3e3de] border-y border-[#e3e3de] text-sm">
                    <div className="flex items-center justify-between py-3">
                      <div>
                        <p className="font-semibold text-[#141619]">Corte Clásico & Fade</p>
                        <p className="text-xs text-[#5c6066]">45 min · Con Diego Herrera</p>
                      </div>
                      <span className="font-mono-num font-semibold text-[#141619]">$380</span>
                    </div>
                    <div className="flex items-center justify-between py-3">
                      <div>
                        <p className="font-semibold text-[#141619]">Perfilado de Barba</p>
                        <p className="text-xs text-[#5c6066]">30 min · Con Andrés Morales</p>
                      </div>
                      <span className="font-mono-num font-semibold text-[#141619]">$260</span>
                    </div>
                    <div className="flex items-center justify-between py-3">
                      <div>
                        <p className="font-semibold text-[#141619]">Ritual Corte + Barba</p>
                        <p className="text-xs text-[#5c6066]">75 min · Con Mateo Salgado</p>
                      </div>
                      <span className="font-mono-num font-semibold text-[#141619]">$580</span>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[#5c6066]">
                    Cada servicio muestra su precio, duración real y especialistas disponibles para evitar confusiones antes de llegar al local.
                  </p>
                </div>
              )}

              {previewTab === 'dueno' && (
                <div className="mt-5 space-y-4">
                  <div className="divide-y divide-[#e3e3de] border-y border-[#e3e3de] text-sm">
                    <div className="flex items-center justify-between gap-3 py-3">
                      <div>
                        <p className="font-semibold text-[#141619]">Emiliano Torres · Perfilado de Barba</p>
                        <p className="text-xs text-[#5c6066]">Mañana · 16:30 · Pendiente de aprobar</p>
                      </div>
                      <span className="text-xs font-semibold text-[#d97706]">Pendiente</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3">
                      <div>
                        <p className="font-semibold text-[#141619]">Sebastián Ortiz · Corte Clásico</p>
                        <p className="text-xs text-[#5c6066]">Mañana · 13:30 · Confirmado por WhatsApp</p>
                      </div>
                      <span className="text-xs font-semibold text-[#16a34a]">Confirmada</span>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[#5c6066]">
                    Desde tu celular o computadora ves quién falta por aprobar, cuánto esperas facturar en la semana y el historial de cada cliente.
                  </p>
                </div>
              )}

              {featuredTenant && (
                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#e3e3de] pt-4">
                  <button
                    type="button"
                    onClick={() => onOpenBooking(featuredTenant.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#181a1d] px-4 py-2 text-xs font-medium text-white hover:bg-[#2c3036] cursor-pointer"
                  >
                    <span>Probar como cliente</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenBusinessAdmin(featuredTenant.id)}
                    className="rounded-lg border border-[#e3e3de] bg-white px-4 py-2 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer"
                  >
                    Probar panel del dueño
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 4. TRUST & PRIVACY + ATTRIBUTABLE SOCIAL PROOF */}
        <section id="confianza" className="mt-20">
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="card-flat lg:col-span-6 p-7 flex flex-col justify-between">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#16a34a]">
                  <ShieldCheck className="h-4 w-4" />
                  Privacidad garantizada por negocio
                </p>
                <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-[#141619]">
                  Tu base de clientes e ingresos son 100 % confidenciales.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#5c6066]">
                  En Turna cada barbería, estética o estudio trabaja dentro de su propio espacio privado e independiente. Ni otros negocios ni el administrador de licencias pueden ver tus citas, teléfonos de clientes, listas de precios ni tus ingresos diarios.
                </p>
              </div>
              <div className="mt-8 grid grid-cols-2 gap-4 border-t border-[#e3e3de] pt-5 text-xs">
                <div>
                  <p className="font-semibold text-[#141619]">Marca personalizable</p>
                  <p className="mt-1 text-[#5c6066]">Cambia colores, foto principal, horarios y mensajes cuando quieras.</p>
                </div>
                <div>
                  <p className="font-semibold text-[#141619]">Directorio propio</p>
                  <p className="mt-1 text-[#5c6066]">Guarda preferencias y notas de servicio de cada cliente recurrente.</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 divide-y divide-[#e3e3de] border-y border-[#e3e3de]">
              <blockquote className="py-5">
                <p className="text-sm leading-relaxed text-[#141619]">
                  “Antes perdíamos 4 o 5 espacios a la semana porque el cliente olvidaba su hora. Ahora en dos minutos mando los recordatorios por WhatsApp y casi toda la agenda llega confirmada.”
                </p>
                <footer className="mt-2.5 text-xs text-[#5c6066]">
                  <span className="font-semibold text-[#141619]">Diego Herrera</span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  Titular en Barbería El Patrón (CDMX)
                </footer>
              </blockquote>

              <blockquote className="py-5">
                <p className="text-sm leading-relaxed text-[#141619]">
                  “Nuestros clientes reservan solos desde Instagram a cualquier hora de la noche, pero nosotros seguimos aprobando cada cita para cuidar los tiempos entre servicios.”
                </p>
                <footer className="mt-2.5 text-xs text-[#5c6066]">
                  <span className="font-semibold text-[#141619]">Mateo Salgado</span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  Especialista en agenda de salón
                </footer>
              </blockquote>

              <blockquote className="py-5">
                <p className="text-sm leading-relaxed text-[#141619]">
                  “Cada negocio conecta su propio número de WhatsApp y su propia base privada. El cliente siente trato directo y profesional desde el primer clic.”
                </p>
                <footer className="mt-2.5 text-xs text-[#5c6066]">
                  <span className="font-semibold text-[#141619]">Andrés Morales</span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  Coordinación de sucursal
                </footer>
              </blockquote>
            </div>
          </div>
        </section>

        {/* 5. LIVE INTERACTIVE DEMO FOR PROSPECTIVE CLIENTS */}
        <section id="demos" className="mt-20">
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#141619]">
                Prueba el portal funcionando en vivo
              </h2>
              <p className="mt-2 max-w-2xl text-[15px] text-[#5c6066]">
                Entra como si fueras un cliente reservando una cita o abre el panel del dueño para aprobar citas, personalizar colores y configurar tu WhatsApp.
              </p>
            </div>
          </div>

          {data.tenants.length === 0 ? (
            <div className="mt-8 card-flat p-8 text-center">
              <p className="text-sm text-[#5c6066]">
                Actualmente no hay portales demo activos. Solicita el tuyo abajo o actívalo desde el panel de licencias.
              </p>
            </div>
          ) : data.tenants.length === 1 ? (
            (() => {
              const tenant = data.tenants[0];
              const serviceCount = data.databases[tenant.id]?.services.filter((s) => s.active).length || 0;
              return (
                <article className="mt-8 card-flat overflow-hidden grid lg:grid-cols-12 lg:items-stretch">
                  <div className="lg:col-span-7 aspect-[16/10] lg:aspect-auto lg:min-h-[340px] bg-[#e8e8e2] overflow-hidden">
                    <SafeImage
                      src={tenant.heroImageUrl}
                      alt={`Ejemplo real de ${tenant.name}`}
                      className="h-full w-full object-cover"
                      fallbackTitle={tenant.name}
                    />
                  </div>
                  <div className="lg:col-span-5 flex flex-col justify-between p-7 md:p-8">
                    <div>
                      <p className="text-xs text-[#5c6066]">
                        {CATEGORY_LABELS[tenant.category] || 'Estudio'}
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        {tenant.city}
                      </p>
                      <h3 className="mt-2 font-display text-2xl font-bold text-[#141619]">
                        {tenant.name}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-[#5c6066]">
                        {tenant.tagline}
                      </p>
                      <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-[#e3e3de] py-4 text-xs">
                        <div>
                          <dt className="text-[#5c6066]">Servicios activos</dt>
                          <dd className="mt-0.5 font-mono-num font-semibold text-[#141619]">{serviceCount} servicios</dd>
                        </div>
                        <div>
                          <dt className="text-[#5c6066]">Horario</dt>
                          <dd className="mt-0.5 font-mono-num font-semibold text-[#141619]">{tenant.openTime} a {tenant.closeTime}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="mt-6 grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenBooking(tenant.id)}
                        className="rounded-lg border border-[#e3e3de] bg-white px-4 py-2.5 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] whitespace-nowrap cursor-pointer"
                      >
                        Portal de citas
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenBusinessAdmin(tenant.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                        style={{ backgroundColor: tenant.accentColor }}
                      >
                        <span>Panel dueño</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })()
          ) : (
            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {data.tenants.map((tenant) => {
                const serviceCount = data.databases[tenant.id]?.services.filter((s) => s.active).length || 0;
                return (
                  <article key={tenant.id} className="card-flat overflow-hidden flex flex-col">
                    <div className="aspect-[16/10] w-full bg-[#e8e8e2] overflow-hidden">
                      <SafeImage
                        src={tenant.heroImageUrl}
                        alt={`Ejemplo real de ${tenant.name}`}
                        className="h-full w-full object-cover"
                        fallbackTitle={tenant.name}
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-6">
                      <div>
                        <p className="text-xs text-[#5c6066]">
                          {CATEGORY_LABELS[tenant.category] || 'Estudio'}
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          {tenant.city}
                        </p>
                        <h3 className="mt-1.5 font-display text-xl font-bold text-[#141619]">
                          {tenant.name}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#5c6066]">
                          {tenant.tagline}
                        </p>
                        <p className="mt-3 font-mono-num text-xs text-[#5c6066]">
                          {serviceCount} servicios · {tenant.openTime} a {tenant.closeTime}
                        </p>
                      </div>

                      <div className="mt-6 grid grid-cols-2 gap-2 border-t border-[#e3e3de] pt-4">
                        <button
                          type="button"
                          onClick={() => onOpenBooking(tenant.id)}
                          className="rounded-lg border border-[#e3e3de] bg-white px-3 py-2 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] whitespace-nowrap cursor-pointer"
                        >
                          Portal de citas
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenBusinessAdmin(tenant.id)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg px-3 py-2 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                          style={{ backgroundColor: tenant.accentColor }}
                        >
                          <span>Panel dueño</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 6. TRANSPARENT PLANS + LEAD CAPTURE */}
        <section id="planes" className="mt-20">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#141619]">
              Planes claros para crecer a tu ritmo
            </h2>
            <p className="mt-2 text-[15px] text-[#5c6066]">
              Renta mensual fija sin plazos forzosos ni porcentajes por cada cliente atendido.
            </p>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {data.plans.map((plan) => (
              <div key={plan.id} className="card-flat flex flex-col justify-between p-6">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#141619]">{plan.name}</h3>
                  <p className="mt-1 text-xs text-[#5c6066]">{plan.audience}</p>
                  <p className="mt-4 font-mono-num text-3xl font-bold text-[#141619]">
                    {formatCurrency(plan.monthlyPrice, plan.currency)}
                    <span className="text-xs font-normal text-[#5c6066]"> / mes</span>
                  </p>
                  <ul className="mt-5 space-y-2.5 border-t border-[#e3e3de] pt-4 text-xs text-[#5c6066]">
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-[#16a34a] shrink-0" />
                      <span className="tabular-nums">Hasta {plan.maxStaff} especialistas activos</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-[#16a34a] shrink-0" />
                      <span className="tabular-nums">{plan.maxMonthlyReminders.toLocaleString('es-MX')} recordatorios WhatsApp / mes</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-[#16a34a] shrink-0" />
                      <span>Portal web y panel exclusivo de tu negocio</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLeadPlanId(plan.id);
                    scrollTo('solicitar');
                  }}
                  className="mt-6 w-full rounded-lg border border-[#e3e3de] bg-white px-4 py-2.5 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer"
                >
                  Elegir {plan.name}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 7. LEAD CAPTURE FORM */}
        <section id="solicitar" className="mt-16 card-flat p-7 md:p-10">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#141619]">
                Activa el portal de tu negocio hoy mismo
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#5c6066]">
                Déjanos tus datos y preparamos tu enlace personalizado con tus servicios, especialistas y mensajes de WhatsApp listos para empezar a recibir citas.
              </p>
              <p className="mt-4 text-xs text-[#5c6066]">
                Incluye 14 días de prueba · Pago por tarjeta o transferencia SPEI al activar
              </p>
            </div>

            <div className="lg:col-span-7">
              {leadSubmitted ? (
                <div className="rounded-xl border border-[#16a34a]/30 bg-[#f0fdf4] p-6">
                  <div className="flex items-center gap-2 text-base font-semibold text-[#14532d]">
                    <Check className="h-5 w-5" />
                    <span>Solicitud recibida para {leadSubmitted.business}</span>
                  </div>
                  <p className="mt-2 text-sm text-[#166534]">
                    Gracias, {leadSubmitted.name}. Te contactaremos al WhatsApp{' '}
                    <span className="font-mono-num font-medium">{leadSubmitted.phone}</span> para activar tu portal con el{' '}
                    <strong>{leadSubmitted.planName}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLeadSubmitted(null);
                      setLeadName('');
                      setLeadBusiness('');
                      setLeadPhone('');
                    }}
                    className="mt-4 text-xs font-medium text-[#14532d] underline underline-offset-4 cursor-pointer"
                  >
                    Enviar otra solicitud
                  </button>
                </div>
              ) : (
                <form onSubmit={handleLeadSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
                  <div>
                    <label htmlFor="lead-name" className="block text-xs font-medium text-[#141619]">
                      Tu nombre
                    </label>
                    <input
                      id="lead-name"
                      type="text"
                      required
                      value={leadName}
                      onChange={(e) => setLeadName(e.target.value)}
                      placeholder="Ej. Roberto Méndez"
                      className="mt-1.5 w-full rounded-lg border border-[#e3e3de] bg-white px-3.5 py-2.5 text-sm text-[#141619]"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-business" className="block text-xs font-medium text-[#141619]">
                      Nombre de tu negocio
                    </label>
                    <input
                      id="lead-business"
                      type="text"
                      required
                      value={leadBusiness}
                      onChange={(e) => setLeadBusiness(e.target.value)}
                      placeholder="Ej. Barbería Central"
                      className="mt-1.5 w-full rounded-lg border border-[#e3e3de] bg-white px-3.5 py-2.5 text-sm text-[#141619]"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-phone" className="block text-xs font-medium text-[#141619]">
                      Tu WhatsApp (10+ dígitos)
                    </label>
                    <input
                      id="lead-phone"
                      type="tel"
                      required
                      value={leadPhone}
                      onChange={(e) => setLeadPhone(e.target.value)}
                      placeholder="+52 55 1234 5678"
                      className="mt-1.5 w-full rounded-lg border border-[#e3e3de] bg-white px-3.5 py-2.5 text-sm text-[#141619] tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-plan" className="block text-xs font-medium text-[#141619]">
                      Plan de interés
                    </label>
                    <select
                      id="lead-plan"
                      value={leadPlanId}
                      onChange={(e) => setLeadPlanId(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#e3e3de] bg-white px-3.5 py-2.5 text-sm text-[#141619]"
                    >
                      {data.plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatCurrency(p.monthlyPrice)}/mes)
                        </option>
                      ))}
                    </select>
                  </div>

                  {leadError && (
                    <p role="alert" className="sm:col-span-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-xs text-[#991b1b]">
                      {leadError}
                    </p>
                  )}

                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full sm:w-auto rounded-lg bg-[#181a1d] px-6 py-3 text-sm font-medium text-white hover:bg-[#2c3036] transition-colors cursor-pointer"
                    >
                      Solicitar activación de mi negocio
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="mt-20 border-t border-[#e3e3de] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-[#5c6066] sm:flex-row sm:items-center">
          <p>Turna · Reservas y mensajes de WhatsApp en un clic para barberías, estéticas y estudios de uñas.</p>
          <div className="flex flex-wrap items-center gap-4">
            <PWAInstallButton variant="subtle" />
            {onOpenPromo && (
              <button
                type="button"
                onClick={onOpenPromo}
                className="hover:text-[#141619] transition-colors whitespace-nowrap cursor-pointer"
              >
                Material promocional
              </button>
            )}
            <button
              type="button"
              onClick={onOpenLicenses}
              className="hover:text-[#141619] transition-colors whitespace-nowrap cursor-pointer"
            >
              Acceso administración
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
