import type { Appointment, Payment, Subscription, TenantSiteSections } from '../types';

export function slugifyTenantId(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function sanitizePhoneForWhatsApp(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

export function isValidPhoneInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 7 || trimmed.length > 24) return false;
  if (!/^[+0-9\- ()]{7,24}$/.test(trimmed)) return false;
  const digits = sanitizePhoneForWhatsApp(trimmed);
  return digits.length >= 10 && digits.length <= 15;
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getOffsetIsoDate(daysOffset: number, baseDate: Date = new Date()): string {
  const copy = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  copy.setDate(copy.getDate() + daysOffset);
  return formatIsoDate(copy);
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1 + months, d || 1);
  return formatIsoDate(dt);
}

export function generateTimeSlots(openTime: string, closeTime: string, slotMinutes: number): string[] {
  const step = Math.max(15, Math.min(180, Math.round(slotMinutes || 30)));
  const [oh, om] = openTime.split(':').map(Number);
  const [ch, cm] = closeTime.split(':').map(Number);
  const start = (oh || 0) * 60 + (om || 0);
  const end = (ch || 0) * 60 + (cm || 0);
  if (end <= start) return [];

  const slots: string[] = [];
  for (let mins = start; mins + step <= end; mins += step) {
    const h = String(Math.floor(mins / 60)).padStart(2, '0');
    const m = String(mins % 60).padStart(2, '0');
    slots.push(`${h}:${m}`);
  }
  return slots;
}

export function isDueForReminder(
  appointment: Pick<Appointment, 'date' | 'time' | 'status' | 'whatsappReminderSent'>,
  baseDate: Date = new Date(),
  targetDaysAhead = 1,
): boolean {
  if (appointment.status !== 'approved') return false;
  if (appointment.whatsappReminderSent) return false;
  const targetDate = getOffsetIsoDate(targetDaysAhead, baseDate);
  return appointment.date === targetDate;
}

export function renderWhatsAppMessage(
  template: string,
  vars: {
    cliente: string;
    negocio: string;
    servicio: string;
    especialista: string;
    fecha: string;
    hora: string;
    linkConfirmacion: string;
  },
): string {
  return template
    .replaceAll('{{cliente}}', vars.cliente)
    .replaceAll('{{negocio}}', vars.negocio)
    .replaceAll('{{servicio}}', vars.servicio)
    .replaceAll('{{especialista}}', vars.especialista)
    .replaceAll('{{fecha}}', vars.fecha)
    .replaceAll('{{hora}}', vars.hora)
    .replaceAll('{{link_confirmacion}}', vars.linkConfirmacion);
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = sanitizePhoneForWhatsApp(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function isValidWhatsAppPhoneNumberId(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return /^\d{5,30}$/.test(trimmed);
}

export type WhatsAppMessagePreset = 'recordatorio' | 'aprobada' | 'reagendar' | 'gracias';

export const WHATSAPP_QUICK_PRESETS: Array<{
  id: WhatsAppMessagePreset;
  label: string;
  description: string;
  template: string;
}> = [
  {
    id: 'recordatorio',
    label: 'Recordatorio',
    description: 'Para recordar la cita un día antes',
    template: '', // Uses the business's saved custom template
  },
  {
    id: 'aprobada',
    label: 'Cita aprobada',
    description: 'Para avisar que ya quedó apartada',
    template:
      'Hola {{cliente}}, tu cita en {{negocio}} quedó aprobada para {{servicio}} con {{especialista}} el {{fecha}} a las {{hora}}. ¡Te esperamos!',
  },
  {
    id: 'reagendar',
    label: 'Reagendar',
    description: 'Por si necesitas mover la hora',
    template:
      'Hola {{cliente}}, te escribimos de {{negocio}} respecto a tu cita de {{servicio}} el {{fecha}} a las {{hora}}. ¿Te funciona cambiar de horario? Respóndenos por aquí.',
  },
  {
    id: 'gracias',
    label: 'Agradecer visita',
    description: 'Para agradecer después del servicio',
    template:
      '¡Gracias por visitarnos, {{cliente}}! Esperamos que hayas disfrutado tu {{servicio}} en {{negocio}}. Cuando gustes agendar tu próxima cita, avísanos por aquí.',
  },
];

export const WHATSAPP_TEMPLATE_VARIABLES = [
  { token: '{{cliente}}', label: 'Cliente' },
  { token: '{{servicio}}', label: 'Servicio' },
  { token: '{{fecha}}', label: 'Fecha' },
  { token: '{{hora}}', label: 'Hora' },
  { token: '{{especialista}}', label: 'Especialista' },
  { token: '{{negocio}}', label: 'Negocio' },
  { token: '{{link_confirmacion}}', label: 'Link confirmar' },
] as const;

export function resolveWhatsAppPresetTemplate(
  preset: WhatsAppMessagePreset,
  customReminderTemplate: string,
): string {
  if (preset === 'recordatorio') return customReminderTemplate;
  const found = WHATSAPP_QUICK_PRESETS.find((p) => p.id === preset);
  return found?.template || customReminderTemplate;
}

export function getUpcomingWhatsAppQueue<
  T extends Pick<Appointment, 'date' | 'time' | 'status' | 'whatsappReminderSent'>,
>(appointments: T[], baseDate: Date = new Date()): T[] {
  const today = getOffsetIsoDate(0, baseDate);
  return appointments
    .filter((a) => a.status === 'approved' && !a.whatsappReminderSent && a.date >= today)
    .sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return a.time.localeCompare(b.time);
    });
}

export function buildBusinessDirectChatUrl(businessPhone: string, prefillText?: string): string | null {
  if (!isValidPhoneInput(businessPhone)) return null;
  const digits = sanitizePhoneForWhatsApp(businessPhone);
  if (!digits) return null;
  if (prefillText && prefillText.trim().length > 0) {
    return `https://wa.me/${digits}?text=${encodeURIComponent(prefillText.trim())}`;
  }
  return `https://wa.me/${digits}`;
}

export function isValidImageSource(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/^\/[a-zA-Z0-9_\-./]+$/.test(trimmed)) return true;
  if (/^https?:\/\/\S+$/i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return true;
  return false;
}

export function reorderListItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export const DEFAULT_SITE_SECTIONS: TenantSiteSections = {
  showHero: true,
  showBanners: true,
  showServices: true,
  showStaff: true,
  showGallery: true,
  showHours: true,
  showWhatsapp: true,
};

export function getEffectiveSiteSections(
  sections?: Partial<TenantSiteSections> | null,
): TenantSiteSections {
  return {
    showHero: sections?.showHero ?? DEFAULT_SITE_SECTIONS.showHero,
    showBanners: sections?.showBanners ?? DEFAULT_SITE_SECTIONS.showBanners,
    showServices: sections?.showServices ?? DEFAULT_SITE_SECTIONS.showServices,
    showStaff: sections?.showStaff ?? DEFAULT_SITE_SECTIONS.showStaff,
    showGallery: sections?.showGallery ?? DEFAULT_SITE_SECTIONS.showGallery,
    showHours: sections?.showHours ?? DEFAULT_SITE_SECTIONS.showHours,
    showWhatsapp: sections?.showWhatsapp ?? DEFAULT_SITE_SECTIONS.showWhatsapp,
  };
}

export function formatCurrency(amount: number, currency: 'MXN' | 'USD' = 'MXN'): string {
  const symbol = currency === 'USD' ? 'US$' : '$';
  return `${symbol}${Math.round(amount).toLocaleString('es-MX')}`;
}

export function formatHumanDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function calculateTenantMetrics(appointments: Appointment[]) {
  const pending = appointments.filter((a) => a.status === 'pending').length;
  const approved = appointments.filter((a) => a.status === 'approved').length;
  const completed = appointments.filter((a) => a.status === 'completed').length;
  const confirmedViaWa = appointments.filter((a) => a.whatsappConfirmedByClient).length;
  const remindersSent = appointments.filter((a) => a.whatsappReminderSent).length;
  const projectedRevenue = appointments
    .filter((a) => a.status === 'approved' || a.status === 'completed')
    .reduce((sum, a) => sum + a.price, 0);
  const confirmationRate =
    remindersSent > 0 ? Math.round((confirmedViaWa / remindersSent) * 100) : 0;

  return {
    total: appointments.length,
    pending,
    approved,
    completed,
    confirmedViaWa,
    remindersSent,
    projectedRevenue,
    confirmationRate,
  };
}

export function calculateSaasMetrics(
  subscriptions: Subscription[],
  payments: Payment[],
) {
  const activeCount = subscriptions.filter((s) => s.status === 'active').length;
  const trialCount = subscriptions.filter((s) => s.status === 'trial').length;
  const pastDueCount = subscriptions.filter((s) => s.status === 'past_due').length;
  const suspendedCount = subscriptions.filter((s) => s.status === 'suspended').length;
  const mrr = subscriptions
    .filter((s) => s.status === 'active')
    .reduce((sum, s) => sum + s.monthlyPrice, 0);
  const collectedRevenue = payments
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + p.amount, 0);
  const pendingPayments = payments.filter((p) => p.status === 'pending').length;

  return {
    totalBusinesses: subscriptions.length,
    activeCount,
    trialCount,
    pastDueCount,
    suspendedCount,
    mrr,
    collectedRevenue,
    pendingPayments,
  };
}

export function isLicenseExpired(periodEndIso: string, todayIso: string = getOffsetIsoDate(0)): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(periodEndIso)) return false;
  return periodEndIso < todayIso;
}

export interface BusinessLicenseFilterItem {
  id: string;
  name: string;
  whatsappNumber?: string;
  databaseNamespace: string;
  ownerEmail?: string;
  status?: string;
}

export function filterBusinessLicenses<T extends BusinessLicenseFilterItem>(
  items: T[],
  queryText: string,
  statusFilter: string = 'all',
): T[] {
  const q = queryText.trim().toLowerCase();
  return items.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      item.name,
      item.id,
      item.databaseNamespace,
      item.ownerEmail || '',
      item.whatsappNumber || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseHex(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '181a1d';
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function computeAccentHover(hex: string): string {
  const [r, g, b] = parseHex(hex);
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, '0');
  return `#${toHex(r * 0.84)}${toHex(g * 0.84)}${toHex(b * 0.84)}`;
}

export function computeAccentSoft(hex: string): string {
  const [r, g, b] = parseHex(hex);
  const mix = (v: number) => clampByte(v * 0.1 + 255 * 0.9);
  const toHex = (v: number) => v.toString(16).padStart(2, '0');
  return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
}

export function validateBookingForm(input: {
  clientName: string;
  clientPhone: string;
  serviceId: string;
  staffId: string;
  date: string;
  time: string;
  notes: string;
}): string | null {
  if (input.clientName.trim().length < 2) {
    return 'Ingresa tu nombre completo (mínimo 2 caracteres).';
  }
  if (input.clientName.trim().length > 100) {
    return 'El nombre no puede exceder 100 caracteres.';
  }
  if (!isValidPhoneInput(input.clientPhone)) {
    return 'Ingresa un número de WhatsApp válido de al menos 10 dígitos.';
  }
  if (!input.serviceId) {
    return 'Selecciona un servicio para continuar.';
  }
  if (!input.staffId) {
    return 'Selecciona un especialista disponible.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return 'Selecciona una fecha válida.';
  }
  if (!/^\d{2}:\d{2}$/.test(input.time)) {
    return 'Selecciona un horario disponible.';
  }
  if (input.notes.length > 300) {
    return 'Las notas no pueden superar 300 caracteres.';
  }
  return null;
}

export const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  approved: 'Aprobada',
  rejected: 'Rechazada',
  completed: 'Completada',
  cancelled: 'Cancelada',
};

export const SUBSCRIPTION_STATUS_LABELS: Record<string, string> = {
  active: 'Activa',
  trial: 'En prueba',
  past_due: 'Pago vencido',
  suspended: 'Suspendida',
};

export const CATEGORY_LABELS: Record<string, string> = {
  barberia: 'Barbería',
  unas: 'Estudio de uñas',
  estetica: 'Estética',
  spa: 'Spa y cuidado',
};

export const CANVAS_TONES: Record<string, { label: string; bg: string; border: string }> = {
  alabaster: { label: 'Alabastro claro', bg: '#f6f6f3', border: '#e3e3de' },
  stone: { label: 'Piedra cálida', bg: '#f1efe9', border: '#ddd9cf' },
  pearl: { label: 'Perla frío', bg: '#f4f6f8', border: '#dde2e7' },
};

export const ACCENT_PRESETS = [
  { name: 'Obsidiana', hex: '#181a1d' },
  { name: 'Bosque', hex: '#1f4a3c' },
  { name: 'Burdeos', hex: '#6b2737' },
  { name: 'Cobalto', hex: '#1e3a5f' },
  { name: 'Bronce', hex: '#7c5329' },
  { name: 'Ciruela', hex: '#4a2c4f' },
];

export type ParsedRoute =
  | { view: 'hub' }
  | { view: 'super_admin' }
  | { view: 'promo' }
  | { view: 'client'; tenantId: string }
  | { view: 'business_admin'; tenantId: string }
  | { view: 'confirm'; token: string; tenantId?: string };

export function parseAppRoute(
  pathname: string,
  search: string,
  knownTenantIds: string[],
): ParsedRoute {
  const params = new URLSearchParams(search);
  const confirmQuery = params.get('confirmar');
  const negocioQuery = params.get('negocio');
  const vistaQuery = params.get('vista');

  if (confirmQuery) {
    return {
      view: 'confirm',
      token: confirmQuery,
      tenantId: negocioQuery || undefined,
    };
  }

  const segments = pathname
    .split('/')
    .map((s) => decodeURIComponent(s).trim().toLowerCase())
    .filter(Boolean);

  if (segments[0] === 'confirmar' && segments[1]) {
    return { view: 'confirm', token: segments[1] };
  }

  if (segments[0] === 'promo' || segments[0] === 'kit-promocional' || vistaQuery === 'promo') {
    return { view: 'promo' };
  }

  if (segments[0] === 'licencias' || vistaQuery === 'licencias') {
    return { view: 'super_admin' };
  }

  if (segments.length >= 1 && segments[0] !== 'index.html') {
    const slug = segments[0];
    if (knownTenantIds.includes(slug)) {
      if (segments[1] === 'admin' || segments[1] === 'panel' || vistaQuery === 'negocio') {
        return { view: 'business_admin', tenantId: slug };
      }
      return { view: 'client', tenantId: slug };
    }
  }

  if (negocioQuery && knownTenantIds.includes(negocioQuery)) {
    if (vistaQuery === 'negocio' || vistaQuery === 'admin') {
      return { view: 'business_admin', tenantId: negocioQuery };
    }
    return { view: 'client', tenantId: negocioQuery };
  }

  if (vistaQuery === 'negocio' && knownTenantIds[0]) {
    return { view: 'business_admin', tenantId: knownTenantIds[0] };
  }

  return { view: 'hub' };
}

export function buildTenantUrls(origin: string, tenantId: string) {
  const base = origin.replace(/\/+$/, '');
  return {
    bookingUrl: `${base}/${encodeURIComponent(tenantId)}`,
    adminUrl: `${base}/${encodeURIComponent(tenantId)}/admin`,
    bookingPath: `/${encodeURIComponent(tenantId)}`,
    adminPath: `/${encodeURIComponent(tenantId)}/admin`,
    licensesUrl: `${base}/licencias`,
  };
}

export function isAuthorizedLicensesEmail(inputEmail: string, allowedEmail: string): boolean {
  const cleanInput = inputEmail.trim().toLowerCase();
  const cleanAllowed = allowedEmail.trim().toLowerCase();
  if (!cleanInput || !cleanAllowed || !cleanInput.includes('@')) return false;
  return cleanInput === cleanAllowed;
}

export function validateLicensesSetupForm(input: {
  email: string;
  password: string;
  confirmPassword: string;
  allowedEmail?: string;
}): string | null {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return 'Ingresa un correo electrónico válido.';
  }
  if (input.allowedEmail && !isAuthorizedLicensesEmail(cleanEmail, input.allowedEmail)) {
    return 'Solo el correo autorizado puede activar el panel de licencias.';
  }
  if (input.password.length < 6) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (input.password.length > 128) {
    return 'La contraseña no puede superar 128 caracteres.';
  }
  if (input.password !== input.confirmPassword) {
    return 'Las contraseñas no coinciden.';
  }
  return null;
}


