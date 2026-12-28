import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Bell,
  Calendar,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  ImagePlus,
  LayoutDashboard,
  MessageCircle,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { PRESET_HERO_IMAGES } from '../data/seedData';
import { useApp } from '../lib/store';
import { useAppUpdater } from '../lib/appUpdater';
import { PWAInstallButton } from './PWAInstallButton';
import type {
  AppointmentStatus,
  AppViewMode,
  CanvasTone,
  HeroLayout,
  TenantBanner,
} from '../types';
import {
  ACCENT_PRESETS,
  buildTenantUrls,
  buildWhatsAppUrl,
  calculateTenantMetrics,
  CANVAS_TONES,
  CATEGORY_LABELS,
  formatCurrency,
  formatHumanDate,
  getEffectiveSiteSections,
  getUpcomingWhatsAppQueue,
  isValidImageSource,
  isValidPhoneInput,
  renderWhatsAppMessage,
  reorderListItem,
  resolveWhatsAppPresetTemplate,
  STATUS_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  WHATSAPP_QUICK_PRESETS,
  WHATSAPP_TEMPLATE_VARIABLES,
  type WhatsAppMessagePreset,
} from '../utils/bookingLogic';
import { compressImageFileToDataUrl } from '../utils/imageUpload';
import { PaymentCheckoutModal } from './PaymentCheckoutModal';
import { SafeImage } from './SafeImage';
import { NotificationsSettingsPanel } from './NotificationsSettingsPanel';

type AdminTab =
  | 'resumen'
  | 'citas'
  | 'whatsapp'
  | 'notificaciones'
  | 'servicios'
  | 'equipo'
  | 'clientes'
  | 'personalizacion'
  | 'suscripcion';

interface Props {
  onNavigate: (mode: AppViewMode) => void;
  onOpenConfirmToken: (token: string) => void;
}

const SIDEBAR_ITEMS: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
  { id: 'citas', label: 'Citas', icon: Calendar },
  { id: 'whatsapp', label: 'Mensajes WhatsApp', icon: MessageCircle },
  { id: 'notificaciones', label: 'Notificaciones', icon: Bell },
  { id: 'servicios', label: 'Servicios', icon: Scissors },
  { id: 'equipo', label: 'Especialistas', icon: Users },
  { id: 'clientes', label: 'Clientes', icon: Users },
  { id: 'personalizacion', label: 'Personalización', icon: Palette },
  { id: 'suscripcion', label: 'Mi suscripción', icon: CreditCard },
];

export function BusinessAdminView({ onNavigate, onOpenConfirmToken }: Props) {
  const {
    data,
    activeTenant,
    updateAppointmentStatus,
    dispatchWhatsAppReminder,
    setWhatsAppReminderSent,
    updateTenantBranding,
    addService,
    toggleServiceActive,
    deleteService,
    addStaff,
    updateStaffAvatar,
    toggleStaffActive,
    deleteStaff,
    addClient,
    updateClientNote,
    deleteClient,
    syncServerUrl,
    notify,
  } = useApp();

  const [tab, setTab] = useState<AdminTab>('resumen');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const appUpdater = useAppUpdater(syncServerUrl);
  const hasAppUpdate = appUpdater.webUpdateAvailable || appUpdater.apkUpdateAvailable;

  const handleSidebarUpdateClick = async () => {
    if (appUpdater.webUpdateAvailable) {
      await appUpdater.applyWebUpdate();
      return;
    }
    if (appUpdater.apkUpdateAvailable) {
      setTab('notificaciones');
      notify(`Versión v${appUpdater.latestVersion} lista para descargar en Notificaciones.`);
      return;
    }
    const next = await appUpdater.checkNow();
    if (next.error) {
      notify(next.error, 'error');
      return;
    }
    if (next.webUpdateAvailable) {
      notify('Actualización lista. Vuelve a pulsar "Actualizar app" para aplicarla.');
    } else if (next.apkUpdateAvailable) {
      setTab('notificaciones');
      notify(`Nueva versión v${next.latestVersion} disponible en Notificaciones.`);
    } else {
      notify(`Tu app está al día (v${next.currentVersion}).`, 'info');
    }
  };
  const tenantUrls = buildTenantUrls(
    typeof window !== 'undefined' ? window.location.origin : '',
    activeTenant.id,
  );
  const copyUniqueUrl = async (key: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      notify('Enlace copiado al portapapeles.');
      window.setTimeout(() => setCopiedKey((p) => (p === key ? null : p)), 2000);
    } catch {
      notify('No se pudo copiar automáticamente.', 'info');
    }
  };
  const [statusFilter, setStatusFilter] = useState<'all' | AppointmentStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [waPreset, setWaPreset] = useState<WhatsAppMessagePreset>('recordatorio');
  const [waScope, setWaScope] = useState<'pendientes' | 'todas'>('pendientes');
  const [waEditingApptId, setWaEditingApptId] = useState<string | null>(null);
  const [waCustomDrafts, setWaCustomDrafts] = useState<Record<string, string>>({});
  const [copiedMsgKey, setCopiedMsgKey] = useState<string | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  // Add service form
  const [srvName, setSrvName] = useState('');
  const [srvCategory, setSrvCategory] = useState('General');
  const [srvDuration, setSrvDuration] = useState(45);
  const [srvPrice, setSrvPrice] = useState(350);
  const [srvDesc, setSrvDesc] = useState('');

  // Add staff form
  const [stfName, setStfName] = useState('');
  const [stfRole, setStfRole] = useState('');
  const [stfSpecialty, setStfSpecialty] = useState('');
  const [stfAvatarUrl, setStfAvatarUrl] = useState('');
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(null);

  // Add client form & filter
  const [cliName, setCliName] = useState('');
  const [cliPhone, setCliPhone] = useState('');
  const [cliVisits, setCliVisits] = useState(1);
  const [cliNotes, setCliNotes] = useState('');
  const [cliError, setCliError] = useState<string | null>(null);
  const [cliSearch, setCliSearch] = useState('');
  const [confirmDeleteClientId, setConfirmDeleteClientId] = useState<string | null>(null);

  // Gallery URL input helper
  const [galleryUrlInput, setGalleryUrlInput] = useState('');

  // Branding local editor state (synced per tenant)
  const buildDraftFromTenant = () => ({
    name: activeTenant.name,
    tagline: activeTenant.tagline,
    welcomeMessage: activeTenant.welcomeMessage,
    logoUrl: activeTenant.logoUrl || '',
    heroImageUrl: activeTenant.heroImageUrl || '',
    heroLayout: (activeTenant.heroLayout || 'split') as HeroLayout,
    banners: activeTenant.banners ? [...activeTenant.banners] : [],
    galleryImages: activeTenant.galleryImages ? [...activeTenant.galleryImages] : [],
    visibleSections: getEffectiveSiteSections(activeTenant.visibleSections),
    accentColor: activeTenant.accentColor,
    canvasTone: activeTenant.canvasTone,
    openTime: activeTenant.openTime,
    closeTime: activeTenant.closeTime,
    slotMinutes: activeTenant.slotMinutes,
    whatsappNumber: activeTenant.whatsappNumber || '',
    whatsappPhoneNumberId: activeTenant.whatsappPhoneNumberId || '',
    whatsappReminderTemplate: activeTenant.whatsappReminderTemplate,
    autoReminderEnabled: activeTenant.autoReminderEnabled,
    autoReminderHoursBefore: activeTenant.autoReminderHoursBefore,
  });

  const [brandDraft, setBrandDraft] = useState(buildDraftFromTenant);
  const [brandError, setBrandError] = useState<string | null>(null);
  const [editingTenantId, setEditingTenantId] = useState(activeTenant.id);

  if (editingTenantId !== activeTenant.id) {
    setEditingTenantId(activeTenant.id);
    setBrandError(null);
    setBrandDraft(buildDraftFromTenant());
  }

  const tenantDb = data.databases[activeTenant.id];
  const appointments = tenantDb?.appointments || [];
  const services = tenantDb?.services || [];
  const staff = tenantDb?.staff || [];
  const clients = tenantDb?.clients || [];
  const reminderLogs = tenantDb?.reminderLogs || [];
  const subscription = data.subscriptions[activeTenant.id];
  const currentPlan = data.plans.find((p) => p.id === subscription?.planId) || data.plans[0];

  const metrics = useMemo(() => calculateTenantMetrics(appointments), [appointments]);

  const pendingWaQueue = useMemo(
    () => getUpcomingWhatsAppQueue(appointments, new Date()),
    [appointments],
  );

  const approvedAppointmentsForWa = useMemo(
    () =>
      appointments
        .filter((a) => a.status === 'approved' || a.status === 'completed')
        .sort((a, b) => {
          const dateCmp = b.date.localeCompare(a.date);
          if (dateCmp !== 0) return dateCmp;
          return a.time.localeCompare(b.time);
        }),
    [appointments],
  );

  const visibleWaAppointments =
    waScope === 'pendientes' ? pendingWaQueue : approvedAppointmentsForWa;

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointments.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.clientName.toLowerCase().includes(q) ||
        a.serviceName.toLowerCase().includes(q) ||
        a.staffName.toLowerCase().includes(q) ||
        a.clientPhone.includes(q)
      );
    });
  }, [appointments, statusFilter, searchQuery]);

  const buildMessageForAppt = (
    appt: (typeof appointments)[number],
    preset: WhatsAppMessagePreset = waPreset,
  ) => {
    const customOverride = waCustomDrafts[appt.id];
    if (customOverride !== undefined) return customOverride;
    const confirmUrl = `${window.location.origin}/confirmar/${encodeURIComponent(appt.confirmationToken)}`;
    const tpl = resolveWhatsAppPresetTemplate(preset, activeTenant.whatsappReminderTemplate);
    return renderWhatsAppMessage(tpl, {
      cliente: appt.clientName,
      negocio: activeTenant.name,
      servicio: appt.serviceName,
      especialista: appt.staffName,
      fecha: appt.date,
      hora: appt.time,
      linkConfirmacion: confirmUrl,
    });
  };

  const handleCopyMessage = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgKey(key);
      notify('Mensaje copiado. Ya puedes pegarlo en WhatsApp.');
      window.setTimeout(() => setCopiedMsgKey((p) => (p === key ? null : p)), 2000);
    } catch {
      notify('No se pudo copiar el mensaje. Selecciónalo manualmente.', 'info');
    }
  };

  const handleImageFileUpload = async (
    file: File | undefined,
    options: { maxWidth: number; maxHeight: number },
    onDone: (dataUrl: string) => void,
  ) => {
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxWidth: options.maxWidth,
        maxHeight: options.maxHeight,
        quality: 0.82,
      });
      onDone(compressed);
      notify('Imagen cargada. Guarda la personalización para publicar los cambios.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo procesar la imagen.', 'error');
    }
  };

  const handleAddBanner = () => {
    const nextBanner: TenantBanner = {
      id: `bnr-${Date.now().toString(36)}`,
      title: 'Promoción especial de temporada',
      subtitle: 'Reserva en línea hoy y obtén atención preferencial en tu próxima visita.',
      imageUrl: brandDraft.heroImageUrl || PRESET_HERO_IMAGES[0].url,
      ctaLabel: 'Reservar ahora',
      active: true,
    };
    setBrandDraft((p) => ({
      ...p,
      banners: [...p.banners, nextBanner],
    }));
  };

  const updateBannerField = (bannerId: string, patch: Partial<TenantBanner>) => {
    setBrandDraft((p) => ({
      ...p,
      banners: p.banners.map((b) => (b.id === bannerId ? { ...b, ...patch } : b)),
    }));
  };

  const handleAddGalleryUrl = () => {
    const clean = galleryUrlInput.trim();
    if (!clean) return;
    if (!isValidImageSource(clean)) {
      notify('Ingresa una URL de imagen válida (https://... o /...).', 'error');
      return;
    }
    if (brandDraft.galleryImages.length >= 6) {
      notify('Puedes mostrar hasta 6 fotos en la galería.', 'info');
      return;
    }
    setBrandDraft((p) => ({
      ...p,
      galleryImages: [...p.galleryImages, clean],
    }));
    setGalleryUrlInput('');
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setBrandError(null);
    const cleanWa = brandDraft.whatsappNumber.trim();
    if (cleanWa && !isValidPhoneInput(cleanWa)) {
      setBrandError('Ingresa un número de WhatsApp válido de al menos 10 dígitos.');
      return;
    }
    if (!isValidImageSource(brandDraft.logoUrl) || !isValidImageSource(brandDraft.heroImageUrl)) {
      setBrandError('Verifica que las URLs del logotipo e imagen principal sean enlaces http(s) o imágenes válidas.');
      return;
    }
    for (const banner of brandDraft.banners) {
      if (!isValidImageSource(banner.imageUrl)) {
        setBrandError(`La imagen del banner "${banner.title || 'Sin título'}" no es válida.`);
        return;
      }
    }
    for (const gUrl of brandDraft.galleryImages) {
      if (!isValidImageSource(gUrl)) {
        setBrandError('Una de las imágenes de la galería tiene un enlace inválido.');
        return;
      }
    }

    await updateTenantBranding(activeTenant.id, {
      ...brandDraft,
      logoUrl: brandDraft.logoUrl.trim(),
      heroImageUrl: brandDraft.heroImageUrl.trim(),
      whatsappNumber: cleanWa,
      whatsappPhoneNumberId: '',
      autoReminderEnabled: false,
    });
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (srvName.trim().length < 2) return;
    await addService(activeTenant.id, {
      name: srvName.trim(),
      category: srvCategory.trim() || 'General',
      durationMin: Number(srvDuration) || 45,
      price: Number(srvPrice) || 0,
      description: srvDesc.trim(),
    });
    setSrvName('');
    setSrvDesc('');
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stfName.trim().length < 2 || stfRole.trim().length < 2) return;
    if (stfAvatarUrl && !isValidImageSource(stfAvatarUrl)) {
      notify('URL de foto de especialista no válida.', 'error');
      return;
    }
    await addStaff(activeTenant.id, {
      name: stfName.trim(),
      role: stfRole.trim(),
      specialty: stfSpecialty.trim() || 'Atención general',
      avatarUrl: stfAvatarUrl.trim(),
    });
    setStfName('');
    setStfRole('');
    setStfSpecialty('');
    setStfAvatarUrl('');
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setCliError(null);
    if (cliName.trim().length < 2) {
      setCliError('Ingresa el nombre del cliente.');
      return;
    }
    if (!isValidPhoneInput(cliPhone)) {
      setCliError('Ingresa un número de teléfono o WhatsApp válido de al menos 10 dígitos.');
      return;
    }
    await addClient(activeTenant.id, {
      name: cliName.trim(),
      phone: cliPhone.trim(),
      totalVisits: Number(cliVisits) || 0,
      notes: cliNotes.trim(),
    });
    setCliName('');
    setCliPhone('');
    setCliVisits(1);
    setCliNotes('');
  };

  const filteredClients = useMemo(() => {
    const q = cliSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q),
    );
  }, [clients, cliSearch]);

  const activeTabLabel = SIDEBAR_ITEMS.find((i) => i.id === tab)?.label || 'Resumen';

  const statusColorClass = (status: AppointmentStatus) => {
    if (status === 'approved' || status === 'completed') return 'text-[#16a34a]';
    if (status === 'pending') return 'text-[#d97706]';
    return 'text-[#dc2626]';
  };

  const previewActiveBanners = brandDraft.banners.filter((b) => b.active);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row" style={{ backgroundColor: 'var(--tenant-canvas)' }}>
      {/* Sidebar (240px desktop, compact horizontal strip mobile) */}
      <aside className="w-full lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--tenant-border)] bg-white">
        <div className="flex flex-col h-full">
          <div className="p-5 border-b border-[var(--tenant-border)]">
            <div className="flex items-center gap-2.5">
              {activeTenant.logoUrl && (
                <SafeImage
                  src={activeTenant.logoUrl}
                  alt={activeTenant.name}
                  className="h-8 w-8 rounded-md object-cover border border-[var(--tenant-border)] shrink-0"
                />
              )}
              <p className="font-display text-base font-bold text-[#141619] truncate">
                {activeTenant.name}
              </p>
            </div>
            <p className="mt-1 text-xs text-[#5c6066] truncate">
              {CATEGORY_LABELS[activeTenant.category] || 'Estudio'} · {activeTenant.city}
            </p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto p-3 lg:flex-1" aria-label="Menú de administración del negocio">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'tenant-accent-soft tenant-accent-text'
                      : 'text-[#5c6066] hover:bg-[#f6f6f3] hover:text-[#141619]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.id === 'citas' && metrics.pending > 0 && (
                    <span className="ml-auto font-mono-num text-xs text-[#d97706]">
                      {metrics.pending}
                    </span>
                  )}
                  {item.id === 'whatsapp' && pendingWaQueue.length > 0 && (
                    <span className="ml-auto font-mono-num text-xs text-[#16a34a]">
                      {pendingWaQueue.length}
                    </span>
                  )}
                  {item.id === 'notificaciones' && hasAppUpdate && (
                    <span className="ml-auto text-[11px] font-semibold text-[#16a34a]">
                      Nueva
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:flex flex-col gap-2 border-t border-[var(--tenant-border)] p-4">
            <button
              type="button"
              onClick={() => copyUniqueUrl('booking', tenantUrls.bookingUrl)}
              className="flex items-center justify-between rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer"
            >
              <span>{copiedKey === 'booking' ? 'Link copiado' : 'Copiar link de citas'}</span>
              {copiedKey === 'booking' ? <Check className="h-3.5 w-3.5 text-[#16a34a]" /> : <Copy className="h-3.5 w-3.5 text-[#5c6066]" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('client')}
              className="flex items-center justify-between rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer"
            >
              <span>Ver mi sitio</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#5c6066]" />
            </button>
            <PWAInstallButton variant="outline" className="w-full" />
            <button
              type="button"
              disabled={appUpdater.checking}
              onClick={() => void handleSidebarUpdateClick()}
              className="flex items-center justify-between rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer disabled:opacity-60"
            >
              <span>
                {appUpdater.checking
                  ? 'Buscando...'
                  : appUpdater.webUpdateAvailable
                    ? 'Aplicar actualización'
                    : 'Actualizar app'}
              </span>
              {hasAppUpdate ? (
                <span className="text-[11px] font-semibold text-[#16a34a]">Nueva</span>
              ) : (
                <RefreshCw className={`h-3.5 w-3.5 text-[#5c6066] ${appUpdater.checking ? 'animate-spin' : ''}`} />
              )}
            </button>
            <button
              type="button"
              onClick={() => copyUniqueUrl('admin', tenantUrls.adminUrl)}
              className="px-3 py-1 text-left text-[11px] font-medium text-[#5c6066] hover:text-[#141619] cursor-pointer truncate"
            >
              {copiedKey === 'admin' ? 'Link del panel copiado' : 'Copiar enlace de este panel'}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[var(--tenant-border)] bg-white/95 px-6 py-4 backdrop-blur-sm">
          <div className="text-sm text-[#5c6066] truncate">
            <span>Panel del negocio</span>
            <span className="mx-2">/</span>
            <span className="font-semibold text-[#141619]">{activeTabLabel}</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton
              variant="outline"
              label="Instalar"
              iosLabel="Instalar"
              className="lg:hidden px-3 py-1.5"
            />
            <button
              type="button"
              onClick={() => onNavigate('client')}
              className="lg:hidden rounded-lg border border-[var(--tenant-border)] px-3 py-1.5 text-xs font-medium text-[#141619] whitespace-nowrap"
            >
              Portal
            </button>
            <button
              type="button"
              onClick={() => setTab('whatsapp')}
              className="tenant-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {pendingWaQueue.length > 0
                ? `WhatsApp (${pendingWaQueue.length})`
                : 'Mensajes WhatsApp'}
            </button>
          </div>
        </header>

        <main className="mx-auto p-6 max-w-6xl w-full space-y-8">
          {/* ---- RESUMEN ---- */}
          {tab === 'resumen' && (
            <>
              <div className="grid grid-cols-2 divide-y divide-[var(--tenant-border)] overflow-hidden rounded-xl border border-[var(--tenant-border)] bg-white md:grid-cols-4 md:divide-x md:divide-y-0">
                <div className="p-5">
                  <p className="text-xs text-[#5c6066]">Pendientes por aprobar</p>
                  <p className="mt-1 font-mono-num text-2xl font-bold text-[#141619]">
                    {metrics.pending}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-[#5c6066]">Citas aprobadas</p>
                  <p className="mt-1 font-mono-num text-2xl font-bold text-[#141619]">
                    {metrics.approved}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-[#5c6066]">Ingreso proyectado</p>
                  <p className="mt-1 font-mono-num text-2xl font-bold text-[#141619]">
                    {formatCurrency(metrics.projectedRevenue)}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-[#5c6066]">Confirmación WhatsApp</p>
                  <p className="mt-1 font-mono-num text-2xl font-bold text-[#141619]">
                    {metrics.confirmationRate}%
                  </p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <section className="card-flat p-6 lg:col-span-8">
                  <div className="flex items-center justify-between border-b border-[var(--tenant-border)] pb-3">
                    <h2 className="font-display text-base font-bold text-[#141619]">
                      Solicitudes recientes
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('citas')}
                      className="text-xs font-medium text-[#5c6066] hover:text-[#141619] underline underline-offset-4 cursor-pointer"
                    >
                      Ver todas
                    </button>
                  </div>

                  {appointments.length === 0 ? (
                    <p className="py-10 text-center text-sm text-[#5c6066]">
                      Aún no hay citas registradas en la base de este negocio.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--tenant-border)]">
                      {appointments.slice(0, 5).map((appt) => (
                        <div
                          key={appt.id}
                          className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#141619] truncate">
                              {appt.clientName}
                              <span className="mx-2 font-normal text-[#5c6066]">·</span>
                              <span className="font-normal text-[#5c6066]">{appt.serviceName}</span>
                            </p>
                            <p className="mt-0.5 text-xs text-[#5c6066] tabular-nums">
                              {formatHumanDate(appt.date)} · {appt.time} · {appt.staffName}
                              <span className="mx-1.5">·</span>
                              <span className={`font-medium ${statusColorClass(appt.status)}`}>
                                {STATUS_LABELS[appt.status]}
                              </span>
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {appt.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => updateAppointmentStatus(activeTenant.id, appt.id, 'approved')}
                                  className="tenant-btn-primary inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Aprobar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateAppointmentStatus(activeTenant.id, appt.id, 'rejected')}
                                  className="rounded-md border border-[var(--tenant-border)] px-3 py-1.5 text-xs font-medium text-[#5c6066] hover:text-[#dc2626] cursor-pointer"
                                >
                                  Rechazar
                                </button>
                              </>
                            )}
                            {appt.status === 'approved' && !appt.whatsappReminderSent && (() => {
                              const msg = buildMessageForAppt(appt, 'recordatorio');
                              const href = buildWhatsAppUrl(appt.clientPhone, msg);
                              return (
                                <>
                                  <a
                                    href={href}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={() => dispatchWhatsAppReminder(activeTenant.id, appt.id, 'manual', msg)}
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--tenant-border)] px-3 py-1.5 text-xs font-medium text-[#141619] hover:border-[#b9b9b2]"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    Abrir WhatsApp
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyMessage(`res-${appt.id}`, msg)}
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--tenant-border)] px-2.5 py-1.5 text-xs font-medium text-[#5c6066] hover:text-[#141619] cursor-pointer"
                                  >
                                    {copiedMsgKey === `res-${appt.id}` ? <Check className="h-3.5 w-3.5 text-[#16a34a]" /> : <Copy className="h-3.5 w-3.5" />}
                                    {copiedMsgKey === `res-${appt.id}` ? 'Copiado' : 'Copiar'}
                                  </button>
                                </>
                              );
                            })()}
                            {appt.whatsappConfirmedByClient && (
                              <span className="text-xs font-medium text-[#16a34a]">Confirmada</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="card-flat h-fit p-6 lg:col-span-4 space-y-4">
                  <h2 className="font-display text-base font-bold text-[#141619]">
                    Estado de tu licencia
                  </h2>
                  <div className="border-t border-[var(--tenant-border)] pt-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-[#5c6066]">Plan</span>
                      <span className="font-semibold text-[#141619]">{currentPlan?.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#5c6066]">Estado</span>
                      <span className="font-medium text-[#141619]">
                        {SUBSCRIPTION_STATUS_LABELS[subscription?.status || 'trial']}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#5c6066]">Vence</span>
                      <span className="font-mono-num text-[#141619]">
                        {subscription?.currentPeriodEnd}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#5c6066]">WhatsApp mes</span>
                      <span className="font-mono-num text-[#141619]">
                        {subscription?.remindersUsedThisMonth || 0} / {currentPlan?.maxMonthlyReminders || 250}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckoutOpen(true)}
                    className="tenant-btn-primary w-full rounded-lg px-4 py-2.5 text-xs font-medium cursor-pointer"
                  >
                    Renovar o mejorar plan
                  </button>
                </section>
              </div>
            </>
          )}

          {/* ---- CITAS ---- */}
          {tab === 'citas' && (
            <section className="card-flat p-6 space-y-5">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#f1f1ec] p-1">
                  {(['all', 'pending', 'approved', 'completed', 'cancelled'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        statusFilter === st ? 'bg-white text-[#141619] shadow-xs' : 'text-[#5c6066] hover:text-[#141619]'
                      }`}
                    >
                      {st === 'all' ? 'Todas' : STATUS_LABELS[st]}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-64">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c6066]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar cliente o servicio"
                    aria-label="Buscar citas"
                    className="w-full rounded-lg border border-[var(--tenant-border)] bg-white py-2 pl-9 pr-3 text-xs text-[#141619]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--tenant-border)] text-xs text-[#5c6066]">
                    <tr>
                      <th className="py-3 pr-4 font-medium">Cliente</th>
                      <th className="py-3 pr-4 font-medium">Servicio</th>
                      <th className="py-3 pr-4 font-medium">Especialista</th>
                      <th className="py-3 pr-4 font-medium">Fecha y hora</th>
                      <th className="py-3 pr-4 font-medium">Estado</th>
                      <th className="py-3 pr-4 font-medium">WhatsApp</th>
                      <th className="py-3 text-right font-medium">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--tenant-border)]">
                    {filteredAppointments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-sm text-[#5c6066]">
                          No hay citas que coincidan con este filtro.
                        </td>
                      </tr>
                    ) : (
                      filteredAppointments.map((appt) => {
                        const confirmUrl = `${window.location.origin}/confirmar/${encodeURIComponent(appt.confirmationToken)}`;
                        const waText = renderWhatsAppMessage(activeTenant.whatsappReminderTemplate, {
                          cliente: appt.clientName,
                          negocio: activeTenant.name,
                          servicio: appt.serviceName,
                          especialista: appt.staffName,
                          fecha: appt.date,
                          hora: appt.time,
                          linkConfirmacion: confirmUrl,
                        });
                        const waHref = buildWhatsAppUrl(appt.clientPhone, waText);

                        return (
                          <tr key={appt.id} className="hover:bg-[#fafaf8]">
                            <td className="py-3.5 pr-4">
                              <p className="font-medium text-[#141619] whitespace-nowrap">{appt.clientName}</p>
                              <p className="font-mono-num text-xs text-[#5c6066]">{appt.clientPhone}</p>
                            </td>
                            <td className="py-3.5 pr-4">
                              <p className="text-[#141619] whitespace-nowrap">{appt.serviceName}</p>
                              <p className="font-mono-num text-xs text-[#5c6066]">{formatCurrency(appt.price)}</p>
                            </td>
                            <td className="py-3.5 pr-4 text-[#5c6066] whitespace-nowrap">{appt.staffName}</td>
                            <td className="py-3.5 pr-4 font-mono-num text-xs text-[#141619] whitespace-nowrap">
                              {appt.date} · {appt.time}
                            </td>
                            <td className={`py-3.5 pr-4 text-xs font-medium whitespace-nowrap ${statusColorClass(appt.status)}`}>
                              {STATUS_LABELS[appt.status]}
                            </td>
                            <td className="py-3.5 pr-4 text-xs text-[#5c6066] whitespace-nowrap">
                              {appt.whatsappConfirmedByClient
                                ? 'Confirmada'
                                : appt.whatsappReminderSent
                                  ? 'Enviado'
                                  : 'Sin enviar'}
                            </td>
                            <td className="py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {appt.status === 'pending' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => updateAppointmentStatus(activeTenant.id, appt.id, 'approved')}
                                      className="tenant-btn-primary rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer"
                                    >
                                      Aprobar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => updateAppointmentStatus(activeTenant.id, appt.id, 'rejected')}
                                      aria-label={`Rechazar cita de ${appt.clientName}`}
                                      className="rounded-md border border-[var(--tenant-border)] p-1 text-[#5c6066] hover:text-[#dc2626] cursor-pointer"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                                {appt.status === 'approved' && (
                                  <>
                                    <a
                                      href={waHref}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={() => dispatchWhatsAppReminder(activeTenant.id, appt.id, 'manual', waText)}
                                      className="inline-flex items-center gap-1 rounded-md border border-[var(--tenant-border)] px-2.5 py-1 text-xs font-medium text-[#141619] hover:border-[#b9b9b2]"
                                    >
                                      <MessageCircle className="h-3.5 w-3.5" />
                                      WhatsApp
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyMessage(`cit-${appt.id}`, waText)}
                                      aria-label={`Copiar mensaje para ${appt.clientName}`}
                                      className="rounded-md border border-[var(--tenant-border)] p-1 text-[#5c6066] hover:text-[#141619] cursor-pointer"
                                    >
                                      {copiedMsgKey === `cit-${appt.id}` ? <Check className="h-3.5 w-3.5 text-[#16a34a]" /> : <Copy className="h-3.5 w-3.5" />}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => updateAppointmentStatus(activeTenant.id, appt.id, 'completed')}
                                      className="rounded-md border border-[var(--tenant-border)] px-2.5 py-1 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer"
                                    >
                                      Completar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onOpenConfirmToken(appt.confirmationToken)}
                                      className="rounded-md px-2 py-1 text-xs font-medium text-[#5c6066] hover:text-[#141619] underline cursor-pointer"
                                    >
                                      Ver cita
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* ---- MENSAJES WHATSAPP (MANUAL) ---- */}
          {tab === 'whatsapp' && (
            <div className="space-y-6">
              <section className="card-flat p-6 space-y-5">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#141619]">
                      Enviar mensajes por WhatsApp
                    </h2>
                    <p className="mt-1 text-sm text-[#5c6066] max-w-[60ch]">
                      Elige el mensaje listo, pulsa <strong>Abrir en WhatsApp</strong> y envíalo tú mismo desde tu número (
                      <span className="font-mono-num font-medium text-[#141619] whitespace-nowrap">
                        {activeTenant.whatsappNumber || 'Sin número configurado'}
                      </span>
                      ). También puedes copiar el texto con un clic.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('personalizacion')}
                    className="text-xs font-medium text-[#141619] underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Editar plantilla o número
                  </button>
                </div>

                {/* Preset picker */}
                <div className="border-t border-[var(--tenant-border)] pt-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#5c6066]">Tipo de mensaje</span>
                    <div className="inline-flex rounded-lg bg-[#f1f1ec] p-1">
                      <button
                        type="button"
                        onClick={() => setWaScope('pendientes')}
                        className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                          waScope === 'pendientes' ? 'bg-white text-[#141619] shadow-xs' : 'text-[#5c6066] hover:text-[#141619]'
                        }`}
                      >
                        Pendientes ({pendingWaQueue.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setWaScope('todas')}
                        className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                          waScope === 'todas' ? 'bg-white text-[#141619] shadow-xs' : 'text-[#5c6066] hover:text-[#141619]'
                        }`}
                      >
                        Todas ({approvedAppointmentsForWa.length})
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {WHATSAPP_QUICK_PRESETS.map((preset) => {
                      const active = waPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setWaPreset(preset.id);
                            setWaCustomDrafts({});
                          }}
                          className={`rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? 'tenant-accent-border tenant-accent-soft tenant-accent-text font-semibold'
                              : 'border-[var(--tenant-border)] bg-white text-[#141619] hover:border-[#b9b9b2]'
                          }`}
                        >
                          <span className="block">{preset.label}</span>
                          <span className="block mt-0.5 text-[11px] font-normal text-[#5c6066]">
                            {preset.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                {visibleWaAppointments.length === 0 ? (
                  <div className="card-flat p-8 text-center space-y-2">
                    <p className="text-sm font-medium text-[#141619]">
                      {waScope === 'pendientes'
                        ? 'No tienes mensajes pendientes por enviar.'
                        : 'Aún no hay citas aprobadas para enviar mensaje.'}
                    </p>
                    <p className="text-xs text-[#5c6066]">
                      {waScope === 'pendientes'
                        ? 'Cuando apruebes nuevas citas aparecerán aquí listas para escribirles.'
                        : 'Aprueba una solicitud en Citas para preparar su mensaje.'}
                    </p>
                  </div>
                ) : (
                  visibleWaAppointments.map((appt) => {
                    const messageText = buildMessageForAppt(appt, waPreset);
                    const waHref = buildWhatsAppUrl(appt.clientPhone, messageText);
                    const isEditing = waEditingApptId === appt.id;
                    const isCopied = copiedMsgKey === `wa-${appt.id}`;
                    const hasCustom = waCustomDrafts[appt.id] !== undefined;

                    return (
                      <article key={appt.id} className="card-flat p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-base font-semibold text-[#141619]">
                              {appt.clientName}
                              <span className="mx-2 font-normal text-[#5c6066]">·</span>
                              <span className="font-normal text-[#5c6066]">{appt.serviceName}</span>
                            </p>
                            <p className="mt-0.5 font-mono-num text-xs text-[#5c6066]">
                              {appt.date} · {appt.time} · {appt.staffName} · {appt.clientPhone}
                            </p>
                          </div>
                          <span
                            className={`text-xs font-medium ${
                              appt.whatsappConfirmedByClient
                                ? 'text-[#16a34a]'
                                : appt.whatsappReminderSent
                                  ? 'text-[#141619]'
                                  : 'text-[#d97706]'
                            }`}
                          >
                            {appt.whatsappConfirmedByClient
                              ? 'Confirmada'
                              : appt.whatsappReminderSent
                                ? 'Marcada como enviada'
                                : 'Pendiente de enviar'}
                          </span>
                        </div>

                        {isEditing ? (
                          <div className="space-y-2">
                            <label htmlFor={`wa-edit-${appt.id}`} className="sr-only">
                              Editar mensaje para {appt.clientName}
                            </label>
                            <textarea
                              id={`wa-edit-${appt.id}`}
                              rows={3}
                              value={messageText}
                              onChange={(e) =>
                                setWaCustomDrafts((prev) => ({
                                  ...prev,
                                  [appt.id]: e.target.value,
                                }))
                              }
                              className="w-full rounded-lg border border-[var(--tenant-border)] bg-white p-3 text-sm leading-relaxed text-[#141619]"
                            />
                            <div className="flex items-center justify-between text-xs">
                              {hasCustom ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setWaCustomDrafts((prev) => {
                                      const next = { ...prev };
                                      delete next[appt.id];
                                      return next;
                                    })
                                  }
                                  className="text-[#5c6066] hover:text-[#141619] underline cursor-pointer"
                                >
                                  Restaurar texto original
                                </button>
                              ) : (
                                <span className="text-[#5c6066]">Personaliza el texto solo para este cliente.</span>
                              )}
                              <button
                                type="button"
                                onClick={() => setWaEditingApptId(null)}
                                className="font-medium text-[#141619] underline cursor-pointer"
                              >
                                Listo
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-lg border border-[var(--tenant-border)] bg-[#fafaf8] px-4 py-3">
                            <p className="text-sm leading-relaxed text-[#141619]">{messageText}</p>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2.5">
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => dispatchWhatsAppReminder(activeTenant.id, appt.id, 'manual', messageText)}
                            className="tenant-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Abrir en WhatsApp
                            <ExternalLink className="h-3 w-3 opacity-80" />
                          </a>

                          <button
                            type="button"
                            onClick={() => handleCopyMessage(`wa-${appt.id}`, messageText)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--tenant-border)] bg-white px-3.5 py-2 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer"
                          >
                            {isCopied ? <Check className="h-3.5 w-3.5 text-[#16a34a]" /> : <Copy className="h-3.5 w-3.5 text-[#5c6066]" />}
                            {isCopied ? 'Copiado' : 'Copiar mensaje'}
                          </button>

                          <button
                            type="button"
                            onClick={() => setWaEditingApptId(isEditing ? null : appt.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-xs font-medium text-[#5c6066] hover:text-[#141619] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {isEditing ? 'Ocultar editor' : 'Editar texto'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setWhatsAppReminderSent(activeTenant.id, appt.id, !appt.whatsappReminderSent)
                            }
                            className="ml-auto text-xs font-medium text-[#5c6066] hover:text-[#141619] underline underline-offset-4 cursor-pointer"
                          >
                            {appt.whatsappReminderSent ? 'Marcar pendiente' : 'Marcar enviado'}
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </section>

              <section className="card-flat p-6">
                <h3 className="font-display text-base font-bold text-[#141619]">
                  Historial de mensajes
                </h3>
                {reminderLogs.length === 0 ? (
                  <p className="py-4 text-sm text-[#5c6066]">Aún no has abierto ningún mensaje de WhatsApp desde aquí.</p>
                ) : (
                  <div className="mt-3 divide-y divide-[var(--tenant-border)]">
                    {reminderLogs.map((log) => (
                      <div key={log.id} className="py-4 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#141619]">
                            {log.clientName} · <span className="font-mono-num font-normal text-[#5c6066]">{log.clientPhone}</span>
                          </span>
                          <span className={log.deliveryStatus === 'confirmed' ? 'font-medium text-[#16a34a]' : 'text-[#5c6066]'}>
                            {log.deliveryStatus === 'confirmed' ? 'Confirmado por cliente' : 'Abierto en WhatsApp'} ·{' '}
                            {new Date(log.sentAt).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-[#5c6066]">{log.messagePreview}</p>
                        {log.whatsappUrl && (
                          <a
                            href={log.whatsappUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium tenant-accent-text underline underline-offset-4"
                          >
                            Volver a abrir chat
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ---- SERVICIOS ---- */}
          {tab === 'servicios' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form onSubmit={handleCreateService} className="card-flat p-6 lg:col-span-4 space-y-4 h-fit">
                <h2 className="font-display text-base font-bold text-[#141619]">Agregar servicio</h2>
                <div>
                  <label htmlFor="srv-name" className="block text-xs font-medium text-[#141619]">Nombre</label>
                  <input id="srv-name" required value={srvName} onChange={(e) => setSrvName(e.target.value)} placeholder="Ej. Gelish + Diseño" className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="srv-cat" className="block text-xs font-medium text-[#141619]">Categoría</label>
                    <input id="srv-cat" value={srvCategory} onChange={(e) => setSrvCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label htmlFor="srv-dur" className="block text-xs font-medium text-[#141619]">Minutos</label>
                    <input id="srv-dur" type="number" min={10} max={480} value={srvDuration} onChange={(e) => setSrvDuration(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm tabular-nums" />
                  </div>
                </div>
                <div>
                  <label htmlFor="srv-price" className="block text-xs font-medium text-[#141619]">Precio (MXN)</label>
                  <input id="srv-price" type="number" min={0} value={srvPrice} onChange={(e) => setSrvPrice(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm tabular-nums" />
                </div>
                <div>
                  <label htmlFor="srv-desc" className="block text-xs font-medium text-[#141619]">Descripción</label>
                  <textarea id="srv-desc" rows={3} value={srvDesc} onChange={(e) => setSrvDesc(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm" />
                </div>
                <button type="submit" className="tenant-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium cursor-pointer">
                  <Plus className="h-4 w-4" />
                  Guardar servicio
                </button>
              </form>

              <section className="card-flat p-6 lg:col-span-8">
                <h2 className="font-display text-base font-bold text-[#141619] border-b border-[var(--tenant-border)] pb-3">
                  Catálogo de {activeTenant.name}
                </h2>
                <div className="divide-y divide-[var(--tenant-border)]">
                  {services.map((srv) => (
                    <div key={srv.id} className="flex items-start justify-between gap-4 py-4">
                      <div>
                        <p className="text-sm font-semibold text-[#141619]">
                          {srv.name}{' '}
                          <span className="font-mono-num font-normal text-xs text-[#5c6066]">
                            · {srv.durationMin} min · {formatCurrency(srv.price)}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-[#5c6066]">{srv.description}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleServiceActive(activeTenant.id, srv.id)}
                          className="rounded-md border border-[var(--tenant-border)] px-2.5 py-1 text-xs font-medium text-[#141619] cursor-pointer"
                        >
                          {srv.active ? 'Activo' : 'Pausado'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteService(activeTenant.id, srv.id)}
                          aria-label={`Eliminar servicio ${srv.name}`}
                          className="rounded-md border border-[var(--tenant-border)] p-1.5 text-[#5c6066] hover:text-[#dc2626] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* ---- EQUIPO ---- */}
          {tab === 'equipo' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form onSubmit={handleCreateStaff} className="card-flat p-6 lg:col-span-4 space-y-4 h-fit">
                <h2 className="font-display text-base font-bold text-[#141619]">Agregar especialista</h2>
                <div>
                  <label htmlFor="stf-name" className="block text-xs font-medium text-[#141619]">Nombre</label>
                  <input id="stf-name" required value={stfName} onChange={(e) => setStfName(e.target.value)} placeholder="Ej. Valeria Soto" className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="stf-role" className="block text-xs font-medium text-[#141619]">Rol</label>
                  <input id="stf-role" required value={stfRole} onChange={(e) => setStfRole(e.target.value)} placeholder="Ej. Barbero Senior / Nail Artist" className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="stf-spec" className="block text-xs font-medium text-[#141619]">Especialidad</label>
                  <input id="stf-spec" value={stfSpecialty} onChange={(e) => setStfSpecialty(e.target.value)} placeholder="Ej. Acrílico y nail art" className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm" />
                </div>
                <div>
                  <span className="block text-xs font-medium text-[#141619]">Foto del especialista (opcional)</span>
                  <div className="mt-1.5 flex items-center gap-3">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-[var(--tenant-border)] bg-[#f6f6f3]">
                      <SafeImage src={stfAvatarUrl} alt="Foto nuevo especialista" className="h-full w-full object-cover" />
                    </div>
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-1.5 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Subir foto</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          void handleImageFileUpload(
                            e.target.files?.[0],
                            { maxWidth: 320, maxHeight: 320 },
                            (url) => setStfAvatarUrl(url),
                          );
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
                <button type="submit" className="tenant-btn-primary w-full rounded-lg px-4 py-2.5 text-sm font-medium cursor-pointer">
                  Añadir al equipo
                </button>
              </form>

              <section className="card-flat p-6 lg:col-span-8">
                <h2 className="font-display text-base font-bold text-[#141619] border-b border-[var(--tenant-border)] pb-3">
                  Equipo activo ({staff.length} / {currentPlan?.maxStaff || 10})
                </h2>
                <div className="divide-y divide-[var(--tenant-border)]">
                  {staff.length === 0 ? (
                    <p className="py-10 text-center text-sm text-[#5c6066]">
                      Aún no hay especialistas en tu equipo. Agrega uno con el formulario de la izquierda.
                    </p>
                  ) : (
                    staff.map((m) => (
                      <div key={m.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-[var(--tenant-border)] bg-[#ecece7]">
                            {m.avatarUrl ? (
                              <SafeImage src={m.avatarUrl} alt={m.name} className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center font-display text-sm font-semibold text-[#5c6066]">
                                {m.name.split(' ').slice(0, 2).map((p) => p[0]).join('')}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#141619] truncate">{m.name}</p>
                            <p className="text-xs text-[#5c6066] truncate">
                              {m.role} · {m.specialty}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <label className="inline-flex items-center gap-1 rounded-md border border-[var(--tenant-border)] bg-white px-2.5 py-1 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer whitespace-nowrap">
                            <Upload className="h-3 w-3" />
                            <span>Foto</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                void handleImageFileUpload(
                                  e.target.files?.[0],
                                  { maxWidth: 320, maxHeight: 320 },
                                  (url) => void updateStaffAvatar(activeTenant.id, m.id, url),
                                );
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {m.avatarUrl && (
                            <button
                              type="button"
                              onClick={() => void updateStaffAvatar(activeTenant.id, m.id, '')}
                              className="rounded-md border border-[var(--tenant-border)] px-2 py-1 text-xs text-[#5c6066] hover:text-[#dc2626] cursor-pointer whitespace-nowrap"
                            >
                              Quitar foto
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleStaffActive(activeTenant.id, m.id)}
                            className="rounded-md border border-[var(--tenant-border)] px-3 py-1 text-xs font-medium text-[#141619] cursor-pointer whitespace-nowrap"
                          >
                            {m.active ? 'Disponible' : 'Inactivo'}
                          </button>
                          {confirmDeleteStaffId === m.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  void deleteStaff(activeTenant.id, m.id);
                                  setConfirmDeleteStaffId(null);
                                }}
                                className="rounded-md bg-[#dc2626] px-2.5 py-1 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                              >
                                Eliminar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteStaffId(null)}
                                className="rounded-md border border-[var(--tenant-border)] bg-white px-2 py-1 text-xs text-[#5c6066] cursor-pointer whitespace-nowrap"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStaffId(m.id)}
                              aria-label={`Eliminar especialista ${m.name}`}
                              className="rounded-md border border-[var(--tenant-border)] p-1.5 text-[#5c6066] hover:text-[#dc2626] hover:border-[#dc2626]/40 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ---- CLIENTES ---- */}
          {tab === 'clientes' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form onSubmit={handleCreateClient} className="card-flat p-6 lg:col-span-4 space-y-4 h-fit" noValidate>
                <h2 className="font-display text-base font-bold text-[#141619]">
                  Agregar cliente frecuente
                </h2>
                <div>
                  <label htmlFor="cli-name" className="block text-xs font-medium text-[#141619]">
                    Nombre completo
                  </label>
                  <input
                    id="cli-name"
                    required
                    value={cliName}
                    onChange={(e) => setCliName(e.target.value)}
                    placeholder="Ej. Andrea Mendoza"
                    className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cli-phone" className="block text-xs font-medium text-[#141619]">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    id="cli-phone"
                    type="tel"
                    required
                    value={cliPhone}
                    onChange={(e) => setCliPhone(e.target.value)}
                    placeholder="+52 55 1234 5678"
                    className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="cli-visits" className="block text-xs font-medium text-[#141619]">
                    Visitas previas
                  </label>
                  <input
                    id="cli-visits"
                    type="number"
                    min={0}
                    max={999}
                    value={cliVisits}
                    onChange={(e) => setCliVisits(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="cli-notes" className="block text-xs font-medium text-[#141619]">
                    Notas o preferencias (opcional)
                  </label>
                  <textarea
                    id="cli-notes"
                    rows={2}
                    value={cliNotes}
                    onChange={(e) => setCliNotes(e.target.value)}
                    placeholder="Ej. Prefiere fade bajo y café americano"
                    className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm"
                  />
                </div>
                {cliError && (
                  <p role="alert" className="rounded-lg border border-[#dc2626]/30 bg-[#fef2f2] px-3 py-2 text-xs text-[#991b1b]">
                    {cliError}
                  </p>
                )}
                <button
                  type="submit"
                  className="tenant-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Añadir cliente
                </button>
              </form>

              <section className="card-flat p-6 lg:col-span-8 space-y-4">
                <div className="flex flex-col gap-3 border-b border-[var(--tenant-border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#141619]">
                      Clientes frecuentes
                    </h2>
                    <p className="text-xs text-[#5c6066]">
                      {clients.length} cliente{clients.length === 1 ? '' : 's'} registrado{clients.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c6066]" />
                    <input
                      type="search"
                      value={cliSearch}
                      onChange={(e) => setCliSearch(e.target.value)}
                      placeholder="Buscar por nombre o teléfono"
                      aria-label="Buscar clientes frecuentes"
                      className="w-full rounded-lg border border-[var(--tenant-border)] bg-white py-2 pl-9 pr-3 text-xs text-[#141619]"
                    />
                  </div>
                </div>

                {filteredClients.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#5c6066]">
                    {clients.length === 0
                      ? 'Aún no tienes clientes frecuentes guardados. Agrega el primero con el formulario.'
                      : 'No hay clientes que coincidan con tu búsqueda.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--tenant-border)]">
                    {filteredClients.map((cli) => {
                      const waUrl = buildWhatsAppUrl(
                        cli.phone,
                        `Hola ${cli.name}, te saludamos de ${activeTenant.name}.`,
                      );
                      return (
                        <div key={cli.id} className="flex flex-col gap-3 py-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#141619] truncate">{cli.name}</p>
                              <p className="font-mono-num text-xs text-[#5c6066]">
                                {cli.phone} · {cli.totalVisits} visita{cli.totalVisits === 1 ? '' : 's'} · última {cli.lastVisitDate}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Abrir WhatsApp de ${cli.name}`}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--tenant-border)] bg-white px-2.5 py-1 text-xs font-medium text-[#141619] hover:border-[#b9b9b2]"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                WhatsApp
                              </a>
                              {confirmDeleteClientId === cli.id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void deleteClient(activeTenant.id, cli.id);
                                      setConfirmDeleteClientId(null);
                                    }}
                                    className="rounded-md bg-[#dc2626] px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
                                  >
                                    Eliminar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteClientId(null)}
                                    className="rounded-md border border-[var(--tenant-border)] bg-white px-2 py-1 text-xs text-[#5c6066] cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteClientId(cli.id)}
                                  aria-label={`Eliminar cliente ${cli.name}`}
                                  className="rounded-md border border-[var(--tenant-border)] p-1.5 text-[#5c6066] hover:text-[#dc2626] hover:border-[#dc2626]/40 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <input
                            type="text"
                            aria-label={`Nota para ${cli.name}`}
                            defaultValue={cli.notes}
                            onBlur={(e) => {
                              if (e.target.value !== cli.notes) {
                                void updateClientNote(activeTenant.id, cli.id, e.target.value);
                              }
                            }}
                            placeholder="Agregar nota o preferencia..."
                            className="w-full rounded-lg border border-[var(--tenant-border)] px-3 py-1.5 text-xs text-[#141619]"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ---- PERSONALIZACIÓN DE SITIO, IMÁGENES Y BANNERS ---- */}
          {tab === 'personalizacion' && (
            <form onSubmit={handleSaveBranding} className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-6">
                {/* 1. Identidad, logotipo y diseño de portada */}
                <section className="card-flat p-6 space-y-5">
                  <div className="border-b border-[var(--tenant-border)] pb-3">
                    <h2 className="font-display text-lg font-bold text-[#141619]">
                      1. Identidad, logotipo y estilo de portada
                    </h2>
                    <p className="mt-0.5 text-xs text-[#5c6066]">
                      Personaliza cómo se presenta tu negocio al entrar a tu portal público.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="br-name" className="block text-xs font-medium text-[#141619]">Nombre comercial</label>
                    <input id="br-name" value={brandDraft.name} onChange={(e) => setBrandDraft((p) => ({ ...p, name: e.target.value }))} className="mt-1.5 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm" />
                  </div>

                  <div>
                    <label htmlFor="br-tag" className="block text-xs font-medium text-[#141619]">Titular principal</label>
                    <input id="br-tag" value={brandDraft.tagline} onChange={(e) => setBrandDraft((p) => ({ ...p, tagline: e.target.value }))} className="mt-1.5 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm" />
                  </div>

                  <div>
                    <label htmlFor="br-welcome" className="block text-xs font-medium text-[#141619]">Mensaje de bienvenida</label>
                    <textarea id="br-welcome" rows={2} value={brandDraft.welcomeMessage} onChange={(e) => setBrandDraft((p) => ({ ...p, welcomeMessage: e.target.value }))} className="mt-1.5 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm" />
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#141619]">Logotipo del negocio</span>
                    <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-[var(--tenant-border)] bg-[#f6f6f3]">
                        <SafeImage src={brandDraft.logoUrl} alt="Logotipo" className="h-full w-full object-cover" />
                      </div>
                      <div className="flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-1.5 text-xs font-medium text-[#141619] hover:border-[#181a1d] cursor-pointer whitespace-nowrap">
                            <Upload className="h-3.5 w-3.5" />
                            <span>Subir logotipo</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                void handleImageFileUpload(
                                  e.target.files?.[0],
                                  { maxWidth: 360, maxHeight: 360 },
                                  (url) => setBrandDraft((p) => ({ ...p, logoUrl: url })),
                                );
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {brandDraft.logoUrl && (
                            <button
                              type="button"
                              onClick={() => setBrandDraft((p) => ({ ...p, logoUrl: '' }))}
                              className="rounded-lg border border-[var(--tenant-border)] px-3 py-1.5 text-xs font-medium text-[#991b1b] hover:bg-[#fef2f2] cursor-pointer"
                            >
                              Quitar
                            </button>
                          )}
                        </div>
                        <input
                          aria-label="URL del logotipo"
                          value={brandDraft.logoUrl.startsWith('data:') ? '' : brandDraft.logoUrl}
                          onChange={(e) => setBrandDraft((p) => ({ ...p, logoUrl: e.target.value }))}
                          placeholder={brandDraft.logoUrl.startsWith('data:') ? 'Imagen subida desde tu dispositivo' : 'O pega enlace https://... de tu logotipo'}
                          className="w-full rounded-lg border border-[var(--tenant-border)] px-3 py-1.5 text-xs text-[#141619]"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#141619]">Estilo de cabecera</span>
                    <div className="mt-2 grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          {
                            id: 'split',
                            title: 'Editorial lateral',
                            desc: 'Título a la izquierda y foto grande a la derecha.',
                          },
                          {
                            id: 'banner',
                            title: 'Banner panorámico',
                            desc: 'Foto ancha de portada con texto y botones encima.',
                          },
                        ] as Array<{ id: HeroLayout; title: string; desc: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBrandDraft((p) => ({ ...p, heroLayout: opt.id }))}
                          className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                            brandDraft.heroLayout === opt.id
                              ? 'border-[#141619] bg-[#f6f6f3]'
                              : 'border-[var(--tenant-border)] bg-white hover:border-[#b9b9b2]'
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#141619]">{opt.title}</p>
                          <p className="mt-0.5 text-[11px] text-[#5c6066]">{opt.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {/* 2. Imagen principal y galería */}
                <section className="card-flat p-6 space-y-5">
                  <div className="border-b border-[var(--tenant-border)] pb-3">
                    <h2 className="font-display text-lg font-bold text-[#141619]">
                      2. Imagen principal y galería de tu sitio
                    </h2>
                    <p className="mt-0.5 text-xs text-[#5c6066]">
                      Sube tus propias fotografías de tu local, cortes o trabajos sin límite de estilo.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <span className="block text-xs font-medium text-[#141619]">Fotografía principal (Hero)</span>
                    <div className="overflow-hidden rounded-xl border border-[var(--tenant-border)] bg-[#e8e8e2] aspect-[16/7]">
                      <SafeImage
                        src={brandDraft.heroImageUrl}
                        alt="Imagen principal del portal"
                        className="h-full w-full object-cover"
                        fallbackTitle="Sin imagen principal"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#181a1d] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2c3036] cursor-pointer whitespace-nowrap">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Subir foto principal</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            void handleImageFileUpload(
                              e.target.files?.[0],
                              { maxWidth: 1280, maxHeight: 800 },
                              (url) => setBrandDraft((p) => ({ ...p, heroImageUrl: url })),
                            );
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {PRESET_HERO_IMAGES.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setBrandDraft((p) => ({ ...p, heroImageUrl: preset.url }))}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                            brandDraft.heroImageUrl === preset.url
                              ? 'border-[#141619] bg-[#f6f6f3] text-[#141619]'
                              : 'border-[var(--tenant-border)] bg-white text-[#5c6066] hover:text-[#141619]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <input
                      aria-label="URL de fotografía principal"
                      value={brandDraft.heroImageUrl.startsWith('data:') ? '' : brandDraft.heroImageUrl}
                      onChange={(e) => setBrandDraft((p) => ({ ...p, heroImageUrl: e.target.value }))}
                      placeholder={
                        brandDraft.heroImageUrl.startsWith('data:')
                          ? 'Fotografía cargada desde tu dispositivo'
                          : 'O pega enlace directo https://... de tu foto de portada'
                      }
                      className="w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-xs text-[#141619]"
                    />
                  </div>

                  {/* Galería del estudio */}
                  <div className="border-t border-[var(--tenant-border)] pt-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="block text-xs font-medium text-[#141619]">
                          Galería de trabajos / estudio ({brandDraft.galleryImages.length}/6)
                        </span>
                        <span className="text-[11px] text-[#5c6066]">
                          Se muestra en tu portal para inspirar confianza con fotos reales.
                        </span>
                      </div>
                      {brandDraft.galleryImages.length < 6 && (
                        <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-1.5 text-xs font-medium text-[#141619] hover:border-[#181a1d] cursor-pointer whitespace-nowrap">
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>Subir foto</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              void handleImageFileUpload(
                                e.target.files?.[0],
                                { maxWidth: 960, maxHeight: 720 },
                                (url) =>
                                  setBrandDraft((p) =>
                                    p.galleryImages.length < 6
                                      ? { ...p, galleryImages: [...p.galleryImages, url] }
                                      : p,
                                  ),
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>

                    {brandDraft.galleryImages.length < 6 && (
                      <div className="flex gap-2">
                        <input
                          type="url"
                          aria-label="Agregar foto por URL a galería"
                          value={galleryUrlInput}
                          onChange={(e) => setGalleryUrlInput(e.target.value)}
                          placeholder="Pegar URL https://... para añadir foto"
                          className="flex-1 rounded-lg border border-[var(--tenant-border)] px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleAddGalleryUrl}
                          className="rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-1.5 text-xs font-medium text-[#141619] hover:border-[#181a1d] cursor-pointer whitespace-nowrap"
                        >
                          Agregar URL
                        </button>
                      </div>
                    )}

                    {brandDraft.galleryImages.length > 0 && (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {brandDraft.galleryImages.map((imgUrl, idx) => (
                          <div key={`${idx}-${imgUrl.slice(0, 24)}`} className="overflow-hidden rounded-lg border border-[var(--tenant-border)] bg-[#f6f6f3]">
                            <div className="aspect-[4/3]">
                              <SafeImage src={imgUrl} alt={`Foto galería ${idx + 1}`} className="h-full w-full object-cover" />
                            </div>
                            <div className="flex items-center justify-between border-t border-[var(--tenant-border)] bg-white px-2 py-1.5">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() =>
                                    setBrandDraft((p) => ({
                                      ...p,
                                      galleryImages: reorderListItem(p.galleryImages, idx, idx - 1),
                                    }))
                                  }
                                  aria-label={`Mover foto ${idx + 1} a la izquierda`}
                                  className="p-1 text-[#5c6066] disabled:opacity-30 hover:text-[#141619] cursor-pointer"
                                >
                                  <ArrowLeft className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === brandDraft.galleryImages.length - 1}
                                  onClick={() =>
                                    setBrandDraft((p) => ({
                                      ...p,
                                      galleryImages: reorderListItem(p.galleryImages, idx, idx + 1),
                                    }))
                                  }
                                  aria-label={`Mover foto ${idx + 1} a la derecha`}
                                  className="p-1 text-[#5c6066] disabled:opacity-30 hover:text-[#141619] cursor-pointer"
                                >
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setBrandDraft((p) => ({
                                    ...p,
                                    galleryImages: p.galleryImages.filter((_, i) => i !== idx),
                                  }))
                                }
                                aria-label={`Eliminar foto ${idx + 1} de galería`}
                                className="p-1 text-[#991b1b] hover:bg-[#fef2f2] rounded cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                {/* 3. Banners promocionales */}
                <section className="card-flat p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--tenant-border)] pb-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#141619]">
                        3. Banners promocionales y anuncios
                      </h2>
                      <p className="mt-0.5 text-xs text-[#5c6066]">
                        Destaca paquetes, promociones de temporada o avisos importantes con imagen propia.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddBanner}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#181a1d] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2c3036] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Añadir banner
                    </button>
                  </div>

                  {brandDraft.banners.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[var(--tenant-border)] p-6 text-center text-xs text-[#5c6066]">
                      Aún no tienes banners. Haz clic en &quot;Añadir banner&quot; para publicar una promoción con imagen en tu sitio.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {brandDraft.banners.map((banner, idx) => (
                        <div key={banner.id} className="rounded-xl border border-[var(--tenant-border)] bg-[#fafaf8] p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono-num text-xs font-semibold text-[#141619]">
                              Banner {idx + 1}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => updateBannerField(banner.id, { active: !banner.active })}
                                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                                  banner.active
                                    ? 'border-[#e3e3de] bg-white text-[#16a34a]'
                                    : 'border-[#e3e3de] bg-white text-[#5c6066]'
                                }`}
                              >
                                {banner.active ? 'Visible' : 'Pausado'}
                              </button>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  setBrandDraft((p) => ({
                                    ...p,
                                    banners: reorderListItem(p.banners, idx, idx - 1),
                                  }))
                                }
                                aria-label={`Subir banner ${idx + 1}`}
                                className="rounded border border-[var(--tenant-border)] bg-white p-1 text-[#5c6066] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === brandDraft.banners.length - 1}
                                onClick={() =>
                                  setBrandDraft((p) => ({
                                    ...p,
                                    banners: reorderListItem(p.banners, idx, idx + 1),
                                  }))
                                }
                                aria-label={`Bajar banner ${idx + 1}`}
                                className="rounded border border-[var(--tenant-border)] bg-white p-1 text-[#5c6066] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setBrandDraft((p) => ({
                                    ...p,
                                    banners: p.banners.filter((b) => b.id !== banner.id),
                                  }))
                                }
                                aria-label={`Eliminar banner ${banner.title || idx + 1}`}
                                className="rounded border border-[var(--tenant-border)] bg-white p-1 text-[#991b1b] hover:bg-[#fef2f2] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-12">
                            <div className="sm:col-span-4 space-y-2">
                              <div className="aspect-[16/10] overflow-hidden rounded-lg border border-[var(--tenant-border)] bg-[#e8e8e2]">
                                <SafeImage
                                  src={banner.imageUrl}
                                  alt={banner.title || 'Imagen del banner'}
                                  className="h-full w-full object-cover"
                                  fallbackTitle="Solo texto"
                                />
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                <label className="inline-flex items-center gap-1 rounded-md border border-[var(--tenant-border)] bg-white px-2.5 py-1 text-[11px] font-medium text-[#141619] hover:border-[#181a1d] cursor-pointer">
                                  <Upload className="h-3 w-3" />
                                  <span>Subir imagen</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={(e) => {
                                      void handleImageFileUpload(
                                        e.target.files?.[0],
                                        { maxWidth: 1200, maxHeight: 600 },
                                        (url) => updateBannerField(banner.id, { imageUrl: url }),
                                      );
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                {banner.imageUrl && (
                                  <button
                                    type="button"
                                    onClick={() => updateBannerField(banner.id, { imageUrl: '' })}
                                    className="rounded-md border border-[var(--tenant-border)] bg-white px-2 py-1 text-[11px] text-[#5c6066] hover:text-[#141619] cursor-pointer"
                                  >
                                    Sin foto
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="sm:col-span-8 space-y-2.5">
                              <div>
                                <label htmlFor={`bn-title-${banner.id}`} className="block text-[11px] font-medium text-[#141619]">
                                  Título del banner
                                </label>
                                <input
                                  id={`bn-title-${banner.id}`}
                                  value={banner.title}
                                  onChange={(e) => updateBannerField(banner.id, { title: e.target.value })}
                                  placeholder="Ej. 20% en Ritual Corte + Barba"
                                  className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-1.5 text-xs"
                                />
                              </div>
                              <div>
                                <label htmlFor={`bn-sub-${banner.id}`} className="block text-[11px] font-medium text-[#141619]">
                                  Descripción o promoción
                                </label>
                                <textarea
                                  id={`bn-sub-${banner.id}`}
                                  rows={2}
                                  value={banner.subtitle}
                                  onChange={(e) => updateBannerField(banner.id, { subtitle: e.target.value })}
                                  className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-1.5 text-xs"
                                />
                              </div>
                              <div className="grid gap-2 sm:grid-cols-2">
                                <div>
                                  <label htmlFor={`bn-cta-${banner.id}`} className="block text-[11px] font-medium text-[#141619]">
                                    Texto del botón
                                  </label>
                                  <input
                                    id={`bn-cta-${banner.id}`}
                                    value={banner.ctaLabel}
                                    onChange={(e) => updateBannerField(banner.id, { ctaLabel: e.target.value })}
                                    placeholder="Reservar promoción"
                                    className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-1.5 text-xs"
                                  />
                                </div>
                                <div>
                                  <label htmlFor={`bn-url-${banner.id}`} className="block text-[11px] font-medium text-[#141619]">
                                    URL de imagen (opcional)
                                  </label>
                                  <input
                                    id={`bn-url-${banner.id}`}
                                    value={banner.imageUrl.startsWith('data:') ? '' : banner.imageUrl}
                                    onChange={(e) => updateBannerField(banner.id, { imageUrl: e.target.value })}
                                    placeholder={banner.imageUrl.startsWith('data:') ? 'Imagen subida' : 'https://...'}
                                    className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-1.5 text-xs"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 4. Colores, horarios y WhatsApp */}
                <section className="card-flat p-6 space-y-5">
                  <div className="border-b border-[var(--tenant-border)] pb-3">
                    <h2 className="font-display text-lg font-bold text-[#141619]">
                      4. Colores, horarios y WhatsApp del negocio
                    </h2>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#141619]">Color de acento</span>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {ACCENT_PRESETS.map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          onClick={() => setBrandDraft((p) => ({ ...p, accentColor: preset.hex }))}
                          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                            brandDraft.accentColor === preset.hex ? 'border-[#141619] bg-[#f6f6f3]' : 'border-[var(--tenant-border)] bg-white'
                          }`}
                        >
                          <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: preset.hex }} />
                          {preset.name}
                        </button>
                      ))}
                      <input
                        type="color"
                        aria-label="Color personalizado"
                        value={brandDraft.accentColor}
                        onChange={(e) => setBrandDraft((p) => ({ ...p, accentColor: e.target.value }))}
                        className="h-8 w-10 cursor-pointer rounded border border-[var(--tenant-border)]"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#141619]">Fondo del portal</span>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {(Object.keys(CANVAS_TONES) as CanvasTone[]).map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          onClick={() => setBrandDraft((p) => ({ ...p, canvasTone: tone }))}
                          className={`rounded-lg border p-2.5 text-left text-xs font-medium cursor-pointer ${
                            brandDraft.canvasTone === tone ? 'border-[#141619]' : 'border-[var(--tenant-border)]'
                          }`}
                          style={{ backgroundColor: CANVAS_TONES[tone].bg }}
                        >
                          {CANVAS_TONES[tone].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="br-open" className="block text-xs font-medium text-[#141619]">Apertura</label>
                      <input id="br-open" type="time" value={brandDraft.openTime} onChange={(e) => setBrandDraft((p) => ({ ...p, openTime: e.target.value }))} className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm tabular-nums" />
                    </div>
                    <div>
                      <label htmlFor="br-close" className="block text-xs font-medium text-[#141619]">Cierre</label>
                      <input id="br-close" type="time" value={brandDraft.closeTime} onChange={(e) => setBrandDraft((p) => ({ ...p, closeTime: e.target.value }))} className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm tabular-nums" />
                    </div>
                    <div>
                      <label htmlFor="br-slot" className="block text-xs font-medium text-[#141619]">Intervalo (min)</label>
                      <select id="br-slot" value={brandDraft.slotMinutes} onChange={(e) => setBrandDraft((p) => ({ ...p, slotMinutes: Number(e.target.value) }))} className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm tabular-nums">
                        <option value={30}>30</option>
                        <option value={45}>45</option>
                        <option value={60}>60</option>
                        <option value={90}>90</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="br-wa-number" className="block text-xs font-medium text-[#141619]">
                      WhatsApp de tu negocio
                    </label>
                    <input
                      id="br-wa-number"
                      type="tel"
                      placeholder="+52 55 1234 5678"
                      value={brandDraft.whatsappNumber}
                      onChange={(e) => setBrandDraft((p) => ({ ...p, whatsappNumber: e.target.value }))}
                      className="mt-1.5 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-sm tabular-nums"
                    />
                    <p className="mt-1 text-[11px] text-[#5c6066]">
                      Número propio que verán tus clientes para contactarte directo.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="br-tpl" className="block text-xs font-medium text-[#141619]">
                      Tu mensaje de recordatorio por WhatsApp
                    </label>
                    <textarea id="br-tpl" rows={3} value={brandDraft.whatsappReminderTemplate} onChange={(e) => setBrandDraft((p) => ({ ...p, whatsappReminderTemplate: e.target.value }))} className="mt-1.5 w-full rounded-lg border border-[var(--tenant-border)] px-3 py-2 text-xs leading-relaxed" />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {WHATSAPP_TEMPLATE_VARIABLES.map((v) => (
                        <button
                          key={v.token}
                          type="button"
                          onClick={() =>
                            setBrandDraft((p) => ({
                              ...p,
                              whatsappReminderTemplate: `${p.whatsappReminderTemplate}${p.whatsappReminderTemplate.endsWith(' ') || !p.whatsappReminderTemplate ? '' : ' '}${v.token}`,
                            }))
                          }
                          className="rounded-md border border-[var(--tenant-border)] bg-[#fafaf8] px-2 py-1 text-[11px] font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer"
                        >
                          + {v.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-[var(--tenant-border)] pt-5 space-y-3">
                    <div>
                      <span className="block text-sm font-semibold text-[#141619]">
                        5. Qué mostrar en tu página de reservas
                      </span>
                      <span className="text-xs text-[#5c6066]">
                        Elige qué secciones de tu negocio verán tus clientes además del formulario de agendar cita.
                      </span>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(
                        [
                          { key: 'showServices', label: 'Lista de servicios y precios' },
                          { key: 'showStaff', label: 'Equipo de especialistas' },
                          { key: 'showHero', label: 'Portada principal con foto' },
                          { key: 'showBanners', label: 'Banners promocionales' },
                          { key: 'showGallery', label: 'Galería de fotos' },
                          { key: 'showHours', label: 'Horario de atención' },
                          { key: 'showWhatsapp', label: 'Botón directo a tu WhatsApp' },
                        ] as const
                      ).map((item) => (
                        <label
                          key={item.key}
                          className="flex items-center gap-2.5 rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-xs font-medium text-[#141619] cursor-pointer hover:border-[#b9b9b2]"
                        >
                          <input
                            type="checkbox"
                            checked={brandDraft.visibleSections[item.key]}
                            onChange={(e) =>
                              setBrandDraft((p) => ({
                                ...p,
                                visibleSections: {
                                  ...p.visibleSections,
                                  [item.key]: e.target.checked,
                                },
                              }))
                            }
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {brandError && (
                    <p role="alert" className="rounded-lg border border-[#dc2626]/30 bg-[#fef2f2] px-3 py-2 text-xs text-[#991b1b]">
                      {brandError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button type="submit" className="tenant-btn-primary rounded-lg px-5 py-2.5 text-sm font-medium cursor-pointer">
                      Guardar personalización
                    </button>
                    <button type="button" onClick={() => onNavigate('client')} className="rounded-lg border border-[var(--tenant-border)] bg-white px-4 py-2.5 text-sm font-medium text-[#141619] hover:border-[#181a1d] cursor-pointer">
                      Ver resultado en vivo
                    </button>
                  </div>
                </section>
              </div>

              {/* Live preview card */}
              <div className="lg:col-span-5">
                <div className="rounded-xl border border-[var(--tenant-border)] p-5 sticky top-24 space-y-4" style={{ backgroundColor: CANVAS_TONES[brandDraft.canvasTone].bg }}>
                  <div className="flex items-center justify-between border-b border-[var(--tenant-border)] pb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      {brandDraft.logoUrl && (
                        <SafeImage
                          src={brandDraft.logoUrl}
                          alt="Logo preview"
                          className="h-7 w-7 rounded-md object-cover border border-[var(--tenant-border)] shrink-0"
                        />
                      )}
                      <p className="font-display text-sm font-bold text-[#141619] truncate">{brandDraft.name}</p>
                    </div>
                    <span className="text-[11px] font-medium text-[#5c6066] shrink-0">Vista previa</span>
                  </div>

                  {/* Booking first preview */}
                  <div className="rounded-lg border border-[var(--tenant-border)] bg-white p-3.5 space-y-2">
                    <p className="font-display text-sm font-bold text-[#141619]">1. Agendar cita</p>
                    <p className="text-[11px] text-[#5c6066]">
                      El cliente elige servicio, horario y fecha de inmediato al abrir tu enlace.
                    </p>
                    <button
                      type="button"
                      className="w-full rounded-md px-3 py-1.5 text-xs font-medium text-white"
                      style={{ backgroundColor: brandDraft.accentColor }}
                    >
                      Confirmar reserva
                    </button>
                  </div>

                  {brandDraft.visibleSections.showHero && (
                    brandDraft.heroLayout === 'banner' ? (
                      <div className="relative overflow-hidden rounded-xl border border-[var(--tenant-border)] bg-[#141619] min-h-[160px] flex items-end p-4">
                        <SafeImage
                          src={brandDraft.heroImageUrl}
                          alt="Portada panorámica"
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />
                        <div className="relative z-10 space-y-1 text-white">
                          <p className="font-display text-base font-bold leading-tight">{brandDraft.tagline}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 rounded-xl border border-[var(--tenant-border)] bg-white p-3">
                        <div className="overflow-hidden rounded-lg border border-[var(--tenant-border)] bg-[#e8e8e2] aspect-[16/9]">
                          <SafeImage
                            src={brandDraft.heroImageUrl}
                            alt="Portada lateral"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <p className="font-display text-sm font-bold leading-tight text-[#141619]">{brandDraft.tagline}</p>
                      </div>
                    )
                  )}

                  {brandDraft.visibleSections.showBanners && previewActiveBanners.length > 0 && (
                    <div className="rounded-xl border border-[var(--tenant-border)] bg-white overflow-hidden">
                      <div className="flex items-center gap-3 p-3">
                        {previewActiveBanners[0].imageUrl && (
                          <div className="h-12 w-16 shrink-0 overflow-hidden rounded-md bg-[#e8e8e2]">
                            <SafeImage
                              src={previewActiveBanners[0].imageUrl}
                              alt={previewActiveBanners[0].title}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#141619] truncate">
                            {previewActiveBanners[0].title}
                          </p>
                          <p className="text-[11px] text-[#5c6066] line-clamp-2">
                            {previewActiveBanners[0].subtitle}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {brandDraft.visibleSections.showGallery && brandDraft.galleryImages.length > 0 && (
                    <div>
                      <p className="text-[11px] font-medium text-[#5c6066] mb-1.5">
                        Galería ({brandDraft.galleryImages.length} fotos)
                      </p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {brandDraft.galleryImages.slice(0, 3).map((g, i) => (
                          <div key={`pv-${i}`} className="aspect-[4/3] overflow-hidden rounded-md border border-[var(--tenant-border)] bg-[#e8e8e2]">
                            <SafeImage src={g} alt={`Galería ${i + 1}`} className="h-full w-full object-cover" />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="border-t border-[var(--tenant-border)] pt-3">
                    {(() => {
                      const previewMsg = renderWhatsAppMessage(brandDraft.whatsappReminderTemplate, {
                        cliente: 'Ana López',
                        negocio: brandDraft.name,
                        servicio: services[0]?.name || 'Servicio',
                        especialista: staff[0]?.name || 'Especialista',
                        fecha: '2026-12-25',
                        hora: '11:00',
                        linkConfirmacion: 'https://turna.app/confirmar/ejemplo',
                      });
                      return (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-medium text-[#5c6066]">Así se verá tu mensaje en WhatsApp</p>
                            <button
                              type="button"
                              onClick={() => handleCopyMessage('preview', previewMsg)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#141619] hover:underline cursor-pointer"
                            >
                              {copiedMsgKey === 'preview' ? 'Copiado' : 'Copiar ejemplo'}
                            </button>
                          </div>
                          <p className="mt-1.5 rounded-lg bg-white border border-[var(--tenant-border)] p-3 text-xs leading-relaxed text-[#141619]">
                            {previewMsg}
                          </p>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* ---- MI SUSCRIPCIÓN ---- */}
          {tab === 'suscripcion' && (
            <div className="space-y-6">
              <section className="card-flat p-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-xs text-[#5c6066]">Plan actual</p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-[#141619]">
                    {currentPlan?.name} · {formatCurrency(currentPlan?.monthlyPrice || 0)}/mes
                  </h2>
                  <p className="mt-1 text-xs text-[#5c6066] tabular-nums">
                    Estado: {SUBSCRIPTION_STATUS_LABELS[subscription?.status || 'trial']} · Próximo corte {subscription?.currentPeriodEnd}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(true)}
                  className="tenant-btn-primary rounded-lg px-5 py-2.5 text-sm font-medium cursor-pointer"
                >
                  Pagar o cambiar de plan
                </button>
              </section>

              <div className="grid gap-4 md:grid-cols-3">
                {data.plans.map((p) => {
                  const isCurrent = p.id === currentPlan?.id;
                  return (
                    <div key={p.id} className={`card-flat p-6 flex flex-col justify-between ${isCurrent ? 'tenant-accent-border' : ''}`}>
                      <div>
                        <p className="text-xs font-medium text-[#5c6066]">{p.audience}</p>
                        <h3 className="mt-2 font-display text-xl font-bold text-[#141619]">{p.name}</h3>
                        <p className="mt-3 font-mono-num text-2xl font-bold text-[#141619]">
                          {formatCurrency(p.monthlyPrice, p.currency)}
                          <span className="text-xs font-normal text-[#5c6066]"> /mes</span>
                        </p>
                        <dl className="mt-5 space-y-2 border-t border-[var(--tenant-border)] pt-4 text-xs text-[#5c6066]">
                          <div className="flex justify-between">
                            <dt>Especialistas</dt>
                            <dd className="font-mono-num font-medium text-[#141619]">Hasta {p.maxStaff}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt>Citas mensuales</dt>
                            <dd className="font-mono-num font-medium text-[#141619]">{p.maxMonthlyAppointments.toLocaleString('es-MX')}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt>Recordatorios WhatsApp</dt>
                            <dd className="font-mono-num font-medium text-[#141619]">{p.maxMonthlyReminders.toLocaleString('es-MX')}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt>Agenda y sitio propios</dt>
                            <dd className="font-medium text-[#141619]">Incluidos</dd>
                          </div>
                        </dl>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCheckoutOpen(true)}
                        className={`mt-6 w-full rounded-lg px-4 py-2 text-xs font-medium cursor-pointer ${
                          isCurrent ? 'border border-[var(--tenant-border)] bg-[#f6f6f3] text-[#141619]' : 'tenant-btn-primary'
                        }`}
                      >
                        {isCurrent ? 'Renovar este plan' : `Cambiar a ${p.name}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'notificaciones' && <NotificationsSettingsPanel />}
        </main>
      </div>

      {checkoutOpen && (
        <PaymentCheckoutModal
          tenantId={activeTenant.id}
          tenantName={activeTenant.name}
          initialPlanId={subscription?.planId || data.plans[0].id}
          onClose={() => setCheckoutOpen(false)}
        />
      )}
    </div>
  );
}
