import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarPlus,
  Check,
  Copy,
  CreditCard,
  Layers,
  LayoutDashboard,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../lib/store';
import type {
  AppViewMode,
  BusinessCategory,
  PaymentMethod,
  Plan,
  SubscriptionStatus,
} from '../types';
import {
  ACCENT_PRESETS,
  buildTenantUrls,
  calculateSaasMetrics,
  CATEGORY_LABELS,
  filterBusinessLicenses,
  formatCurrency,
  getOffsetIsoDate,
  isLicenseExpired,
  isValidPhoneInput,
  SUBSCRIPTION_STATUS_LABELS,
} from '../utils/bookingLogic';
import { PaymentCheckoutModal } from './PaymentCheckoutModal';
import { LicensesAuthGate } from './LicensesAuthGate';

type SuperTab = 'resumen' | 'negocios' | 'planes' | 'pagos';
type StatusFilter = 'all' | SubscriptionStatus;

interface Props {
  onNavigate: (mode: AppViewMode, tenantId?: string) => void;
}

export function SuperAdminView({ onNavigate }: Props) {
  return (
    <LicensesAuthGate onBackToHub={() => onNavigate('hub')}>
      {({ email, onLogout }) => (
        <LicensesDashboardContent
          adminEmail={email}
          onLogout={onLogout}
          onBackToHub={() => onNavigate('hub')}
        />
      )}
    </LicensesAuthGate>
  );
}

interface ContentProps {
  adminEmail: string;
  onLogout: () => Promise<void>;
  onBackToHub: () => void;
}

function LicensesDashboardContent({ adminEmail, onLogout, onBackToHub }: ContentProps) {
  const {
    data,
    createTenant,
    updateBusinessLicense,
    renewTenantLicense,
    deleteTenant,
    updateSubscriptionStatus,
    changeTenantPlan,
    createPlan,
    updatePlanPricing,
    recordManualLicensePayment,
    updatePaymentStatus,
    resetDemoWorkspace,
    notify,
  } = useApp();

  const [tab, setTab] = useState<SuperTab>('resumen');
  const [newTenantOpen, setNewTenantOpen] = useState(false);
  const [editTenantId, setEditTenantId] = useState<string | null>(null);
  const [deleteTenantId, setDeleteTenantId] = useState<string | null>(null);
  const [billingTenantId, setBillingTenantId] = useState<string | null>(null);
  const [newPlanOpen, setNewPlanOpen] = useState(false);
  const [manualPaymentOpen, setManualPaymentOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const copyLink = async (key: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      notify('Enlace único copiado.');
      window.setTimeout(() => setCopiedKey((p) => (p === key ? null : p)), 2000);
    } catch {
      notify('No se pudo copiar el enlace.', 'info');
    }
  };

  // Create new business license form
  const [bizName, setBizName] = useState('');
  const [bizCategory, setBizCategory] = useState<BusinessCategory>('barberia');
  const [bizCity, setBizCity] = useState('Ciudad de México');
  const [bizAddress, setBizAddress] = useState('');
  const [bizEmail, setBizEmail] = useState('');
  const [bizWhatsapp, setBizWhatsapp] = useState('');
  const [bizPlan, setBizPlan] = useState('profesional');
  const [bizAccent, setBizAccent] = useState('#181a1d');
  const [bizError, setBizError] = useState<string | null>(null);

  // Edit business & license form
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<BusinessCategory>('barberia');
  const [editCity, setEditCity] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editPlan, setEditPlan] = useState('profesional');
  const [editStatus, setEditStatus] = useState<SubscriptionStatus>('active');
  const [editPeriodEnd, setEditPeriodEnd] = useState(getOffsetIsoDate(30));
  const [editAccent, setEditAccent] = useState('#181a1d');
  const [editError, setEditError] = useState<string | null>(null);

  // New plan form
  const [planName, setPlanName] = useState('');
  const [planAudience, setPlanAudience] = useState('');
  const [planPrice, setPlanPrice] = useState('799');
  const [planStaff, setPlanStaff] = useState('4');
  const [planAppts, setPlanAppts] = useState('500');
  const [planReminders, setPlanReminders] = useState('300');
  const [planError, setPlanError] = useState<string | null>(null);

  // Manual payment form
  const [payTenantId, setPayTenantId] = useState(data.tenants[0]?.id || '');
  const [payPlanId, setPayPlanId] = useState(data.plans[0]?.id || 'profesional');
  const [payAmount, setPayAmount] = useState('999');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('spei_transfer');
  const [payMarkPaid, setPayMarkPaid] = useState(true);
  const [payError, setPayError] = useState<string | null>(null);

  const subscriptionsList = useMemo(() => Object.values(data.subscriptions), [data.subscriptions]);
  const saasMetrics = useMemo(
    () => calculateSaasMetrics(subscriptionsList, data.payments),
    [subscriptionsList, data.payments],
  );

  const filteredTenants = useMemo(() => {
    const items = data.tenants.map((t) => {
      const sub = data.subscriptions[t.id];
      return {
        ...t,
        ownerEmail: sub?.ownerEmail || '',
        status: sub?.status || 'trial',
      };
    });
    return filterBusinessLicenses(items, searchQuery, statusFilter);
  }, [data.subscriptions, data.tenants, searchQuery, statusFilter]);

  const openEditModal = (tenantId: string) => {
    const t = data.tenants.find((item) => item.id === tenantId);
    const sub = data.subscriptions[tenantId];
    if (!t) return;
    setEditName(t.name);
    setEditCategory(t.category);
    setEditCity(t.city);
    setEditAddress(t.address);
    setEditEmail(sub?.ownerEmail || '');
    setEditWhatsapp(t.whatsappNumber || '');
    setEditPlan(sub?.planId || data.plans[0]?.id || 'basico');
    setEditStatus(sub?.status || 'trial');
    setEditPeriodEnd(sub?.currentPeriodEnd || getOffsetIsoDate(30));
    setEditAccent(t.accentColor);
    setEditError(null);
    setEditTenantId(tenantId);
  };

  const openManualPaymentModal = () => {
    const firstTenant = data.tenants[0];
    const sub = firstTenant ? data.subscriptions[firstTenant.id] : undefined;
    const plan = data.plans.find((p) => p.id === (sub?.planId || data.plans[0]?.id));
    setPayTenantId(firstTenant?.id || '');
    setPayPlanId(plan?.id || data.plans[0]?.id || '');
    setPayAmount(String(plan?.monthlyPrice ?? 999));
    setPayMethod('spei_transfer');
    setPayMarkPaid(true);
    setPayError(null);
    setManualPaymentOpen(true);
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setBizError(null);
    if (bizName.trim().length < 2) {
      setBizError('Ingresa el nombre del negocio.');
      return;
    }
    if (!bizEmail.includes('@')) {
      setBizError('Ingresa un correo electrónico válido para el titular.');
      return;
    }
    if (bizWhatsapp.trim() && !isValidPhoneInput(bizWhatsapp)) {
      setBizError('Ingresa un número de WhatsApp válido de al menos 10 dígitos.');
      return;
    }
    await createTenant({
      name: bizName,
      category: bizCategory,
      city: bizCity,
      address: bizAddress,
      ownerEmail: bizEmail,
      whatsappNumber: bizWhatsapp,
      planId: bizPlan,
      accentColor: bizAccent,
    });
    setBizName('');
    setBizAddress('');
    setBizEmail('');
    setBizWhatsapp('');
    setNewTenantOpen(false);
    setTab('negocios');
  };

  const handleSaveEditTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTenantId) return;
    setEditError(null);
    if (editName.trim().length < 2) {
      setEditError('Ingresa el nombre del negocio.');
      return;
    }
    if (!editEmail.includes('@')) {
      setEditError('Ingresa un correo válido para el titular.');
      return;
    }
    if (editWhatsapp.trim() && !isValidPhoneInput(editWhatsapp)) {
      setEditError('Ingresa un WhatsApp válido de al menos 10 dígitos.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editPeriodEnd)) {
      setEditError('Selecciona una fecha de vencimiento válida.');
      return;
    }
    await updateBusinessLicense(editTenantId, {
      name: editName,
      category: editCategory,
      city: editCity,
      address: editAddress,
      ownerEmail: editEmail,
      whatsappNumber: editWhatsapp,
      planId: editPlan,
      status: editStatus,
      currentPeriodEnd: editPeriodEnd,
      accentColor: editAccent,
    });
    setEditTenantId(null);
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanError(null);
    if (planName.trim().length < 2) {
      setPlanError('Ingresa el nombre del plan.');
      return;
    }
    const price = Number(planPrice);
    const staff = Number(planStaff);
    const appts = Number(planAppts);
    const reminders = Number(planReminders);
    if (Number.isNaN(price) || price < 0) {
      setPlanError('Ingresa un precio válido.');
      return;
    }
    await createPlan({
      name: planName,
      audience: planAudience,
      monthlyPrice: price,
      maxStaff: Math.max(1, staff || 1),
      maxMonthlyAppointments: Math.max(1, appts || 100),
      maxMonthlyReminders: Math.max(0, reminders || 0),
    });
    setPlanName('');
    setPlanAudience('');
    setPlanPrice('799');
    setPlanStaff('4');
    setPlanAppts('500');
    setPlanReminders('300');
    setNewPlanOpen(false);
  };

  const handleRecordManualPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayError(null);
    const amountNum = Number(payAmount);
    if (!payTenantId) {
      setPayError('Selecciona un negocio.');
      return;
    }
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      setPayError('Ingresa un monto mayor a cero.');
      return;
    }
    await recordManualLicensePayment({
      tenantId: payTenantId,
      planId: payPlanId,
      amount: amountNum,
      method: payMethod,
      markPaid: payMarkPaid,
    });
    setManualPaymentOpen(false);
    setTab('pagos');
  };

  const navItems: Array<{ id: SuperTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'resumen', label: 'Resumen licencias', icon: LayoutDashboard },
    { id: 'negocios', label: 'Negocios y licencias', icon: Building2 },
    { id: 'planes', label: 'Planes y precios', icon: Layers },
    { id: 'pagos', label: 'Pagos de licencias', icon: CreditCard },
  ];

  const subStatusClass = (status: SubscriptionStatus) => {
    if (status === 'active') return 'text-[#16a34a]';
    if (status === 'trial') return 'text-[#1e3a5f]';
    if (status === 'past_due') return 'text-[#d97706]';
    return 'text-[#dc2626]';
  };

  const billingTenant = billingTenantId ? data.tenants.find((t) => t.id === billingTenantId) : null;
  const editTenant = editTenantId ? data.tenants.find((t) => t.id === editTenantId) : null;
  const deleteTargetTenant = deleteTenantId ? data.tenants.find((t) => t.id === deleteTenantId) : null;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#f6f6f3]">
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#e3e3de] bg-white">
        <div className="flex flex-col h-full">
          <div className="p-5 border-b border-[#e3e3de]">
            <p className="font-display text-base font-bold text-[#141619]">Turna Licencias</p>
            <p className="mt-0.5 text-xs text-[#5c6066]">Solo licencias · Sin acceso a movimientos</p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto p-3 lg:flex-1" aria-label="Menú de licencias">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-[#181a1d] text-white' : 'text-[#5c6066] hover:bg-[#f6f6f3] hover:text-[#141619]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:flex flex-col gap-2 border-t border-[#e3e3de] p-4">
            <div className="rounded-lg bg-[#f6f6f3] px-3 py-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#141619]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#16a34a]" />
                Sesión exclusiva
              </p>
              <p className="mt-0.5 text-[11px] text-[#5c6066] truncate" title={adminEmail}>
                {adminEmail}
              </p>
            </div>
            <button
              type="button"
              onClick={onBackToHub}
              className="rounded-lg border border-[#e3e3de] bg-white px-3 py-2 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] text-left cursor-pointer"
            >
              Ver directorio de enlaces
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#e3e3de] bg-white px-3 py-2 text-xs font-medium text-[#991b1b] hover:bg-[#fef2f2] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Cerrar sesión
            </button>
            <button
              type="button"
              onClick={resetDemoWorkspace}
              className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 text-left text-[11px] text-[#5c6066] hover:text-[#141619] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Restablecer demo única
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[#e3e3de] bg-white/95 px-6 py-4 backdrop-blur-sm">
          <div className="text-sm text-[#5c6066] truncate">
            <span>Licencias</span>
            <span className="mx-2">/</span>
            <span className="font-semibold text-[#141619]">
              {navItems.find((i) => i.id === tab)?.label}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBackToHub}
              className="lg:hidden rounded-lg border border-[#e3e3de] px-3 py-1.5 text-xs font-medium text-[#141619] cursor-pointer whitespace-nowrap shrink-0"
            >
              Directorio
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              aria-label="Cerrar sesión de licencias"
              className="lg:hidden inline-flex items-center gap-1 rounded-lg border border-[#e3e3de] px-2.5 py-1.5 text-xs font-medium text-[#991b1b] cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
            <button
              type="button"
              onClick={() => setNewTenantOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#181a1d] px-4 py-2 text-xs font-medium text-white hover:bg-[#2c3036] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Nueva licencia
            </button>
          </div>
        </header>

        <main className="mx-auto p-6 max-w-6xl w-full space-y-8">
          {/* ---- RESUMEN LICENCIAS (strictly no business appointments/movements) ---- */}
          {tab === 'resumen' && (
            <>
              <div className="grid grid-cols-2 divide-y divide-[#e3e3de] overflow-hidden rounded-xl border border-[#e3e3de] bg-white md:grid-cols-4 md:divide-x md:divide-y-0">
                <div className="p-5">
                  <p className="text-xs text-[#5c6066]">Ingreso mensual (MRR)</p>
                  <p className="mt-1 font-mono-num text-2xl font-bold text-[#141619]">
                    {formatCurrency(saasMetrics.mrr)}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-[#5c6066]">Licencias activas</p>
                  <p className="mt-1 font-mono-num text-2xl font-bold text-[#141619]">
                    {saasMetrics.activeCount} / {saasMetrics.totalBusinesses}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-[#5c6066]">Licencias cobradas</p>
                  <p className="mt-1 font-mono-num text-2xl font-bold text-[#141619]">
                    {formatCurrency(saasMetrics.collectedRevenue)}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-[#5c6066]">Licencias en prueba</p>
                  <p className="mt-1 font-mono-num text-2xl font-bold text-[#141619]">
                    {saasMetrics.trialCount}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setTab('negocios')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3e3de] bg-white px-4 py-2 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Administrar negocios y licencias
                </button>
                <button
                  type="button"
                  onClick={openManualPaymentModal}
                  disabled={data.tenants.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3e3de] bg-white px-4 py-2 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Registrar pago manual
                </button>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <section className="card-flat p-6 lg:col-span-7">
                  <h2 className="font-display text-base font-bold text-[#141619] border-b border-[#e3e3de] pb-3">
                    Estado de licencias por negocio
                  </h2>
                  <p className="mt-2 text-xs text-[#5c6066]">
                    Por privacidad de cada negocio, este panel no muestra sus citas, clientes ni ingresos operativos.
                  </p>
                  <div className="mt-2 divide-y divide-[#e3e3de]">
                    {data.tenants.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[#5c6066]">
                        Aún no hay negocios activos. Haz clic en &quot;Nueva licencia&quot; para dar de alta el primero.
                      </div>
                    ) : (
                      data.tenants.map((t) => {
                        const sub = data.subscriptions[t.id];
                        const plan = data.plans.find((p) => p.id === sub?.planId);
                        const expired = sub ? isLicenseExpired(sub.currentPeriodEnd) : false;
                        return (
                          <div
                            key={t.id}
                            className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#141619] truncate">{t.name}</p>
                              <p className="font-mono-num text-xs text-[#5c6066] truncate">
                                {t.databaseNamespace} · {CATEGORY_LABELS[t.category]}
                                {sub?.currentPeriodEnd ? ` · Vence ${sub.currentPeriodEnd}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 text-xs shrink-0">
                              <span className="font-medium text-[#141619]">{plan?.name}</span>
                              <span className={`font-medium ${subStatusClass(sub?.status || 'trial')}`}>
                                {SUBSCRIPTION_STATUS_LABELS[sub?.status || 'trial']}
                              </span>
                              {expired && <span className="font-semibold text-[#dc2626]">Vencida</span>}
                              <button
                                type="button"
                                onClick={() => openEditModal(t.id)}
                                className="text-[#5c6066] hover:text-[#141619] underline underline-offset-4 cursor-pointer"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => setBillingTenantId(t.id)}
                                className="text-[#141619] underline underline-offset-4 cursor-pointer"
                              >
                                Cobrar
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>

                <section className="card-flat h-fit p-6 lg:col-span-5">
                  <h2 className="font-display text-base font-bold text-[#141619] border-b border-[#e3e3de] pb-3">
                    Últimos pagos de licencias
                  </h2>
                  <div className="divide-y divide-[#e3e3de]">
                    {data.payments.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[#5c6066]">
                        Sin movimientos de licencias registrados todavía.
                      </div>
                    ) : (
                      data.payments.slice(0, 5).map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-3 py-3.5 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium text-[#141619] truncate">{p.tenantName}</p>
                            <p className="font-mono-num text-xs text-[#5c6066]">{p.reference}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono-num font-semibold text-[#141619]">
                              {formatCurrency(p.amount, p.currency)}
                            </p>
                            <p
                              className={`text-xs font-medium ${
                                p.status === 'paid'
                                  ? 'text-[#16a34a]'
                                  : p.status === 'refunded'
                                    ? 'text-[#5c6066]'
                                    : 'text-[#d97706]'
                              }`}
                            >
                              {p.status === 'paid'
                                ? 'Pagado'
                                : p.status === 'pending'
                                  ? 'Pendiente'
                                  : 'Reembolsado'}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ---- NEGOCIOS Y LICENCIAS ---- */}
          {tab === 'negocios' && (
            <section className="card-flat p-6 space-y-5">
              <div className="flex flex-col gap-4 border-b border-[#e3e3de] pb-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-[#141619]">
                    Control de negocios, licencias y enlaces únicos
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5c6066]">
                    Edita datos del cliente, renueva vencimientos (+1 mes), cambia plan o elimina negocios sin ver sus movimientos internos.
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5c6066]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar negocio, correo o WhatsApp"
                      aria-label="Buscar negocio o licencia"
                      className="w-full sm:w-64 rounded-lg border border-[#e3e3de] bg-white pl-8 pr-3 py-1.5 text-xs text-[#141619] focus:border-[#181a1d] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filtrar por estado de licencia">
                {(
                  [
                    { id: 'all', label: `Todas (${data.tenants.length})` },
                    { id: 'active', label: `Activas (${saasMetrics.activeCount})` },
                    { id: 'trial', label: `En prueba (${saasMetrics.trialCount})` },
                    { id: 'past_due', label: `Pago vencido (${saasMetrics.pastDueCount})` },
                    { id: 'suspended', label: `Suspendidas (${saasMetrics.suspendedCount})` },
                  ] as Array<{ id: StatusFilter; label: string }>
                ).map((item) => {
                  const active = statusFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(item.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#181a1d] text-white'
                          : 'border border-[#e3e3de] bg-white text-[#5c6066] hover:text-[#141619]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e3e3de] text-xs text-[#5c6066]">
                    <tr>
                      <th className="py-3 pr-4 font-medium">Negocio y titular</th>
                      <th className="py-3 pr-4 font-medium">Base aislada y enlaces</th>
                      <th className="py-3 pr-4 font-medium">Plan</th>
                      <th className="py-3 pr-4 font-medium">Estado</th>
                      <th className="py-3 pr-4 font-medium">Vencimiento</th>
                      <th className="py-3 text-right font-medium">Gestión</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3e3de]">
                    {filteredTenants.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-xs text-[#5c6066]">
                          No hay negocios que coincidan con tu filtro.
                        </td>
                      </tr>
                    ) : (
                      filteredTenants.map((t) => {
                        const sub = data.subscriptions[t.id];
                        const urls = buildTenantUrls(origin, t.id);
                        const expired = sub ? isLicenseExpired(sub.currentPeriodEnd) : false;
                        return (
                          <tr key={t.id} className="hover:bg-[#fafaf8]">
                            <td className="py-4 pr-4 align-top">
                              <p className="font-semibold text-[#141619] whitespace-nowrap">{t.name}</p>
                              <p className="text-xs text-[#5c6066]">
                                {CATEGORY_LABELS[t.category]} · {t.city}
                              </p>
                              <p className="mt-0.5 text-xs text-[#5c6066]">
                                {sub?.ownerEmail || 'Sin correo'}
                                {t.whatsappNumber ? ` · WA ${t.whatsappNumber}` : ''}
                              </p>
                            </td>
                            <td className="py-4 pr-4 align-top">
                              <p className="font-mono-num text-xs text-[#141619]">{t.databaseNamespace}</p>
                              <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[#5c6066]">
                                <button
                                  type="button"
                                  onClick={() => copyLink(`${t.id}-b`, urls.bookingUrl)}
                                  className="inline-flex items-center gap-1 hover:text-[#141619] cursor-pointer"
                                >
                                  {copiedKey === `${t.id}-b` ? (
                                    <Check className="h-3 w-3 text-[#16a34a]" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  <span>{urls.bookingPath}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => copyLink(`${t.id}-a`, urls.adminUrl)}
                                  className="inline-flex items-center gap-1 hover:text-[#141619] cursor-pointer"
                                >
                                  {copiedKey === `${t.id}-a` ? (
                                    <Check className="h-3 w-3 text-[#16a34a]" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  <span>{urls.adminPath}</span>
                                </button>
                              </div>
                            </td>
                            <td className="py-4 pr-4 align-top">
                              <select
                                aria-label={`Plan de ${t.name}`}
                                value={sub?.planId || data.plans[0]?.id || 'basico'}
                                onChange={(e) => void changeTenantPlan(t.id, e.target.value)}
                                className="rounded-md border border-[#e3e3de] bg-white px-2.5 py-1 text-xs font-medium text-[#141619]"
                              >
                                {data.plans.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} ({formatCurrency(p.monthlyPrice)})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-4 pr-4 align-top">
                              <select
                                aria-label={`Estado de licencia de ${t.name}`}
                                value={sub?.status || 'trial'}
                                onChange={(e) =>
                                  void updateSubscriptionStatus(t.id, e.target.value as SubscriptionStatus)
                                }
                                className={`rounded-md border border-[#e3e3de] bg-white px-2.5 py-1 text-xs font-semibold ${subStatusClass(sub?.status || 'trial')}`}
                              >
                                <option value="active">Activa</option>
                                <option value="trial">En prueba</option>
                                <option value="past_due">Pago vencido</option>
                                <option value="suspended">Suspendida</option>
                              </select>
                            </td>
                            <td className="py-4 pr-4 align-top font-mono-num text-xs whitespace-nowrap">
                              <p className={expired ? 'font-semibold text-[#dc2626]' : 'text-[#141619]'}>
                                {sub?.currentPeriodEnd}
                              </p>
                              {expired && <p className="text-[11px] font-semibold text-[#dc2626]">Vencida</p>}
                            </td>
                            <td className="py-4 text-right align-top">
                              <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => void renewTenantLicense(t.id, 1)}
                                  title="Renovar 1 mes y activar licencia"
                                  className="inline-flex items-center gap-1 rounded-md border border-[#e3e3de] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <CalendarPlus className="h-3.5 w-3.5" />
                                  +1 mes
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(t.id)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#e3e3de] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setBillingTenantId(t.id)}
                                  className="rounded-md bg-[#181a1d] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#2c3036] whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Cobrar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTenantId(t.id)}
                                  aria-label={`Eliminar ${t.name}`}
                                  className="inline-flex items-center justify-center rounded-md border border-[#e3e3de] bg-white p-1.5 text-[#991b1b] hover:bg-[#fef2f2] shrink-0 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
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

          {/* ---- PLANES Y PRECIOS ---- */}
          {tab === 'planes' && (
            <div className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-[#141619]">
                    Catálogo de planes de licencia
                  </h2>
                  <p className="text-xs text-[#5c6066]">
                    Ajusta tarifas mensuales, cupos por negocio o crea un plan a la medida.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewPlanOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#181a1d] px-4 py-2 text-xs font-medium text-white hover:bg-[#2c3036] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nuevo plan
                </button>
              </div>

              <div className="grid gap-5 md:grid-cols-3">
                {data.plans.map((p) => (
                  <PlanEditorCard
                    key={p.id}
                    plan={p}
                    onSave={(patch) => updatePlanPricing(p.id, patch)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ---- PAGOS DE LICENCIAS ---- */}
          {tab === 'pagos' && (
            <section className="card-flat p-6 overflow-x-auto space-y-4">
              <div className="flex flex-col gap-3 border-b border-[#e3e3de] pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-[#141619]">
                    Pagos de suscripciones y licencias
                  </h2>
                  <p className="text-xs text-[#5c6066]">
                    Únicamente cobros por uso de licencia Turna (no incluye ventas ni citas de clientes).
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-num text-xs font-semibold text-[#141619]">
                    Total cobrado: {formatCurrency(saasMetrics.collectedRevenue)}
                  </span>
                  <button
                    type="button"
                    onClick={openManualPaymentModal}
                    disabled={data.tenants.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#181a1d] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2c3036] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Registrar pago
                  </button>
                </div>
              </div>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#e3e3de] text-xs text-[#5c6066]">
                  <tr>
                    <th className="py-3 pr-4 font-medium">Referencia</th>
                    <th className="py-3 pr-4 font-medium">Negocio</th>
                    <th className="py-3 pr-4 font-medium">Método</th>
                    <th className="py-3 pr-4 font-medium">Fecha</th>
                    <th className="py-3 pr-4 font-medium text-right">Monto</th>
                    <th className="py-3 pr-4 font-medium">Estado</th>
                    <th className="py-3 text-right font-medium">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3e3de]">
                  {data.payments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs text-[#5c6066]">
                        Sin pagos de licencia registrados todavía.
                      </td>
                    </tr>
                  ) : (
                    data.payments.map((pay) => (
                      <tr key={pay.id} className="hover:bg-[#fafaf8]">
                        <td className="py-3.5 pr-4 font-mono-num text-xs font-medium text-[#141619]">{pay.reference}</td>
                        <td className="py-3.5 pr-4 font-medium text-[#141619] whitespace-nowrap">{pay.tenantName}</td>
                        <td className="py-3.5 pr-4 text-xs text-[#5c6066] whitespace-nowrap">
                          {pay.method === 'stripe_card'
                            ? 'Stripe'
                            : pay.method === 'spei_transfer'
                              ? 'SPEI'
                              : 'Tarjeta'}
                        </td>
                        <td className="py-3.5 pr-4 font-mono-num text-xs text-[#5c6066] whitespace-nowrap">
                          {new Date(pay.createdAt).toLocaleDateString('es-MX')}
                        </td>
                        <td className="py-3.5 pr-4 font-mono-num font-semibold text-right text-[#141619]">
                          {formatCurrency(pay.amount, pay.currency)}
                        </td>
                        <td
                          className={`py-3.5 pr-4 text-xs font-medium ${
                            pay.status === 'paid'
                              ? 'text-[#16a34a]'
                              : pay.status === 'refunded'
                                ? 'text-[#5c6066]'
                                : 'text-[#d97706]'
                          }`}
                        >
                          {pay.status === 'paid'
                            ? 'Pagado'
                            : pay.status === 'pending'
                              ? 'Pendiente'
                              : 'Reembolsado'}
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap">
                          {pay.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => void updatePaymentStatus(pay.id, 'paid')}
                              className="rounded-md bg-[#181a1d] px-3 py-1 text-xs font-medium text-white cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Acreditar pago
                            </button>
                          )}
                          {pay.status === 'paid' && (
                            <button
                              type="button"
                              onClick={() => void updatePaymentStatus(pay.id, 'refunded')}
                              className="rounded-md border border-[#e3e3de] bg-white px-3 py-1 text-xs font-medium text-[#5c6066] hover:text-[#141619] cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Reembolsar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </section>
          )}
        </main>
      </div>

      {/* Create New Tenant / Isolated Database License Modal */}
      {newTenantOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-tenant-title"
        >
          <form onSubmit={handleCreateTenant} className="w-full max-w-lg rounded-xl border border-[#e3e3de] bg-white p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#e3e3de] pb-3">
              <div>
                <h2 id="new-tenant-title" className="font-display text-lg font-bold text-[#141619]">
                  Alta de nueva licencia y base independiente
                </h2>
                <p className="mt-0.5 text-xs text-[#5c6066]">
                  Se genera un espacio aislado y enlaces exclusivos para el titular del negocio.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewTenantOpen(false)}
                aria-label="Cerrar modal"
                className="p-1 text-[#5c6066] hover:text-[#141619] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="nt-name" className="block text-xs font-medium text-[#141619]">Nombre del negocio</label>
                <input
                  id="nt-name"
                  required
                  value={bizName}
                  onChange={(e) => setBizName(e.target.value)}
                  placeholder="Ej. Studio Imperial"
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="nt-cat" className="block text-xs font-medium text-[#141619]">Giro</label>
                <select
                  id="nt-cat"
                  value={bizCategory}
                  onChange={(e) => setBizCategory(e.target.value as BusinessCategory)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                >
                  <option value="barberia">Barbería</option>
                  <option value="unas">Estudio de uñas</option>
                  <option value="estetica">Estética</option>
                  <option value="spa">Spa y cuidado</option>
                </select>
              </div>
              <div>
                <label htmlFor="nt-plan" className="block text-xs font-medium text-[#141619]">Plan asignado</label>
                <select
                  id="nt-plan"
                  value={bizPlan}
                  onChange={(e) => setBizPlan(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                >
                  {data.plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCurrency(p.monthlyPrice)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="nt-city" className="block text-xs font-medium text-[#141619]">Ciudad</label>
                <input
                  id="nt-city"
                  value={bizCity}
                  onChange={(e) => setBizCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="nt-email" className="block text-xs font-medium text-[#141619]">Correo del titular</label>
                <input
                  id="nt-email"
                  type="email"
                  required
                  value={bizEmail}
                  onChange={(e) => setBizEmail(e.target.value)}
                  placeholder="dueno@negocio.mx"
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="nt-wa" className="block text-xs font-medium text-[#141619]">
                  WhatsApp del negocio (propio del cliente)
                </label>
                <input
                  id="nt-wa"
                  type="tel"
                  value={bizWhatsapp}
                  onChange={(e) => setBizWhatsapp(e.target.value)}
                  placeholder="+52 55 1234 5678"
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="nt-addr" className="block text-xs font-medium text-[#141619]">Dirección</label>
                <input
                  id="nt-addr"
                  value={bizAddress}
                  onChange={(e) => setBizAddress(e.target.value)}
                  placeholder="Calle y colonia"
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <span className="block text-xs font-medium text-[#141619]">Color de marca</span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {ACCENT_PRESETS.map((pr) => (
                    <button
                      key={pr.hex}
                      type="button"
                      onClick={() => setBizAccent(pr.hex)}
                      aria-label={pr.name}
                      className={`h-7 w-7 rounded-full border-2 cursor-pointer ${
                        bizAccent === pr.hex ? 'border-[#141619] scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: pr.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {bizError && (
              <p role="alert" className="text-xs text-[#991b1b]">{bizError}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewTenantOpen(false)}
                className="rounded-lg border border-[#e3e3de] px-4 py-2 text-sm font-medium text-[#141619] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#181a1d] px-4 py-2 text-sm font-medium text-white cursor-pointer"
              >
                Crear licencia
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Existing Business & License Modal */}
      {editTenant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-tenant-title"
        >
          <form
            onSubmit={handleSaveEditTenant}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-[#e3e3de] bg-white p-6 space-y-4"
          >
            <div className="flex items-start justify-between border-b border-[#e3e3de] pb-3">
              <div>
                <h2 id="edit-tenant-title" className="font-display text-lg font-bold text-[#141619]">
                  Editar negocio y licencia
                </h2>
                <p className="mt-0.5 font-mono-num text-xs text-[#5c6066]">
                  {editTenant.databaseNamespace} · /{editTenant.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTenantId(null)}
                aria-label="Cerrar edición"
                className="p-1 text-[#5c6066] hover:text-[#141619] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="ed-name" className="block text-xs font-medium text-[#141619]">Nombre del negocio</label>
                <input
                  id="ed-name"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ed-cat" className="block text-xs font-medium text-[#141619]">Giro</label>
                <select
                  id="ed-cat"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as BusinessCategory)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                >
                  <option value="barberia">Barbería</option>
                  <option value="unas">Estudio de uñas</option>
                  <option value="estetica">Estética</option>
                  <option value="spa">Spa y cuidado</option>
                </select>
              </div>
              <div>
                <label htmlFor="ed-city" className="block text-xs font-medium text-[#141619]">Ciudad</label>
                <input
                  id="ed-city"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ed-email" className="block text-xs font-medium text-[#141619]">Correo del titular</label>
                <input
                  id="ed-email"
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ed-wa" className="block text-xs font-medium text-[#141619]">WhatsApp del negocio</label>
                <input
                  id="ed-wa"
                  type="tel"
                  value={editWhatsapp}
                  onChange={(e) => setEditWhatsapp(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="ed-addr" className="block text-xs font-medium text-[#141619]">Dirección</label>
                <input
                  id="ed-addr"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ed-plan" className="block text-xs font-medium text-[#141619]">Plan</label>
                <select
                  id="ed-plan"
                  value={editPlan}
                  onChange={(e) => setEditPlan(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                >
                  {data.plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCurrency(p.monthlyPrice)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ed-status" className="block text-xs font-medium text-[#141619]">Estado de licencia</label>
                <select
                  id="ed-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as SubscriptionStatus)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                >
                  <option value="active">Activa</option>
                  <option value="trial">En prueba</option>
                  <option value="past_due">Pago vencido</option>
                  <option value="suspended">Suspendida</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="ed-end" className="block text-xs font-medium text-[#141619]">Fecha de vencimiento</label>
                <input
                  id="ed-end"
                  type="date"
                  required
                  value={editPeriodEnd}
                  onChange={(e) => setEditPeriodEnd(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 font-mono-num text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <span className="block text-xs font-medium text-[#141619]">Color de marca</span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {ACCENT_PRESETS.map((pr) => (
                    <button
                      key={pr.hex}
                      type="button"
                      onClick={() => setEditAccent(pr.hex)}
                      aria-label={pr.name}
                      className={`h-7 w-7 rounded-full border-2 cursor-pointer ${
                        editAccent === pr.hex ? 'border-[#141619] scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: pr.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {editError && (
              <p role="alert" className="text-xs text-[#991b1b]">{editError}</p>
            )}

            <div className="flex justify-end gap-2 border-t border-[#e3e3de] pt-3">
              <button
                type="button"
                onClick={() => setEditTenantId(null)}
                className="rounded-lg border border-[#e3e3de] px-4 py-2 text-sm font-medium text-[#141619] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#181a1d] px-4 py-2 text-sm font-medium text-white cursor-pointer"
              >
                Guardar cambios
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Business & License Deletion Modal */}
      {deleteTargetTenant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-tenant-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#e3e3de] bg-white p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#e3e3de] pb-3">
              <h2 id="delete-tenant-title" className="font-display text-lg font-bold text-[#141619]">
                Eliminar negocio y licencia
              </h2>
              <button
                type="button"
                onClick={() => setDeleteTenantId(null)}
                aria-label="Cancelar eliminación"
                className="p-1 text-[#5c6066] hover:text-[#141619] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-[#141619]">
              ¿Seguro que deseas eliminar <span className="font-semibold">{deleteTargetTenant.name}</span>?
            </p>
            <p className="text-xs text-[#5c6066] leading-relaxed">
              Se eliminará su licencia, su espacio aislado (<span className="font-mono-num">{deleteTargetTenant.databaseNamespace}</span>), su portal público (<span className="font-mono-num">/{deleteTargetTenant.id}</span>) y su historial de pagos de licencia.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTenantId(null)}
                className="rounded-lg border border-[#e3e3de] px-4 py-2 text-sm font-medium text-[#141619] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = deleteTargetTenant.id;
                  setDeleteTenantId(null);
                  void deleteTenant(id);
                }}
                className="rounded-lg bg-[#991b1b] px-4 py-2 text-sm font-medium text-white hover:bg-[#7f1d1d] cursor-pointer"
              >
                Sí, eliminar negocio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create New Plan Modal */}
      {newPlanOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-plan-title"
        >
          <form onSubmit={handleCreatePlan} className="w-full max-w-md rounded-xl border border-[#e3e3de] bg-white p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#e3e3de] pb-3">
              <h2 id="new-plan-title" className="font-display text-lg font-bold text-[#141619]">
                Nuevo plan de licencia
              </h2>
              <button
                type="button"
                onClick={() => setNewPlanOpen(false)}
                aria-label="Cerrar modal de plan"
                className="p-1 text-[#5c6066] hover:text-[#141619] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="np-name" className="block text-xs font-medium text-[#141619]">Nombre del plan</label>
                <input
                  id="np-name"
                  required
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="Ej. Corporativo"
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="np-aud" className="block text-xs font-medium text-[#141619]">Descripción corta</label>
                <input
                  id="np-aud"
                  value={planAudience}
                  onChange={(e) => setPlanAudience(e.target.value)}
                  placeholder="Para cadenas o múltiples cabinas"
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="np-price" className="block text-xs font-medium text-[#141619]">Precio mensual (MXN)</label>
                <input
                  id="np-price"
                  type="number"
                  min={0}
                  required
                  value={planPrice}
                  onChange={(e) => setPlanPrice(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 font-mono-num text-sm"
                />
              </div>
              <div>
                <label htmlFor="np-staff" className="block text-xs font-medium text-[#141619]">Máx. especialistas</label>
                <input
                  id="np-staff"
                  type="number"
                  min={1}
                  required
                  value={planStaff}
                  onChange={(e) => setPlanStaff(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 font-mono-num text-sm"
                />
              </div>
              <div>
                <label htmlFor="np-appts" className="block text-xs font-medium text-[#141619]">Citas / mes</label>
                <input
                  id="np-appts"
                  type="number"
                  min={1}
                  required
                  value={planAppts}
                  onChange={(e) => setPlanAppts(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 font-mono-num text-sm"
                />
              </div>
              <div>
                <label htmlFor="np-wa" className="block text-xs font-medium text-[#141619]">Recordatorios WA / mes</label>
                <input
                  id="np-wa"
                  type="number"
                  min={0}
                  required
                  value={planReminders}
                  onChange={(e) => setPlanReminders(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 font-mono-num text-sm"
                />
              </div>
            </div>
            {planError && <p role="alert" className="text-xs text-[#991b1b]">{planError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewPlanOpen(false)}
                className="rounded-lg border border-[#e3e3de] px-4 py-2 text-sm font-medium text-[#141619] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#181a1d] px-4 py-2 text-sm font-medium text-white cursor-pointer"
              >
                Crear plan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Manual License Payment Modal */}
      {manualPaymentOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-pay-title"
        >
          <form onSubmit={handleRecordManualPayment} className="w-full max-w-md rounded-xl border border-[#e3e3de] bg-white p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#e3e3de] pb-3">
              <h2 id="manual-pay-title" className="font-display text-lg font-bold text-[#141619]">
                Registrar pago de licencia
              </h2>
              <button
                type="button"
                onClick={() => setManualPaymentOpen(false)}
                aria-label="Cerrar registro de pago"
                className="p-1 text-[#5c6066] hover:text-[#141619] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="mp-tenant" className="block text-xs font-medium text-[#141619]">Negocio</label>
                <select
                  id="mp-tenant"
                  value={payTenantId}
                  onChange={(e) => setPayTenantId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                >
                  {data.tenants.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="mp-plan" className="block text-xs font-medium text-[#141619]">Plan</label>
                  <select
                    id="mp-plan"
                    value={payPlanId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setPayPlanId(nextId);
                      const chosen = data.plans.find((p) => p.id === nextId);
                      if (chosen) setPayAmount(String(chosen.monthlyPrice));
                    }}
                    className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                  >
                    {data.plans.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="mp-amount" className="block text-xs font-medium text-[#141619]">Monto (MXN)</label>
                  <input
                    id="mp-amount"
                    type="number"
                    min={1}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 font-mono-num text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="mp-method" className="block text-xs font-medium text-[#141619]">Método</label>
                <select
                  id="mp-method"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 text-sm"
                >
                  <option value="spei_transfer">Transferencia SPEI</option>
                  <option value="stripe_card">Tarjeta (Stripe)</option>
                  <option value="sandbox_card">Tarjeta / Efectivo</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#141619] cursor-pointer">
                <input
                  type="checkbox"
                  checked={payMarkPaid}
                  onChange={(e) => setPayMarkPaid(e.target.checked)}
                />
                Acreditar ahora y renovar licencia 1 mes
              </label>
            </div>
            {payError && <p role="alert" className="text-xs text-[#991b1b]">{payError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualPaymentOpen(false)}
                className="rounded-lg border border-[#e3e3de] px-4 py-2 text-sm font-medium text-[#141619] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#181a1d] px-4 py-2 text-sm font-medium text-white cursor-pointer"
              >
                Guardar pago
              </button>
            </div>
          </form>
        </div>
      )}

      {billingTenant && (
        <PaymentCheckoutModal
          tenantId={billingTenant.id}
          tenantName={billingTenant.name}
          initialPlanId={data.subscriptions[billingTenant.id]?.planId || data.plans[0]?.id || 'basico'}
          onClose={() => setBillingTenantId(null)}
        />
      )}
    </div>
  );
}

function PlanEditorCard({
  plan,
  onSave,
}: {
  plan: Plan;
  onSave: (
    patch: Partial<
      Pick<
        Plan,
        'name' | 'audience' | 'monthlyPrice' | 'maxStaff' | 'maxMonthlyAppointments' | 'maxMonthlyReminders' | 'active'
      >
    >,
  ) => Promise<void>;
}) {
  const [name, setName] = useState(plan.name);
  const [audience, setAudience] = useState(plan.audience);
  const [monthlyPrice, setMonthlyPrice] = useState(String(plan.monthlyPrice));
  const [maxStaff, setMaxStaff] = useState(String(plan.maxStaff));
  const [maxMonthlyAppointments, setMaxMonthlyAppointments] = useState(String(plan.maxMonthlyAppointments));
  const [maxMonthlyReminders, setMaxMonthlyReminders] = useState(String(plan.maxMonthlyReminders));

  useEffect(() => {
    setName(plan.name);
    setAudience(plan.audience);
    setMonthlyPrice(String(plan.monthlyPrice));
    setMaxStaff(String(plan.maxStaff));
    setMaxMonthlyAppointments(String(plan.maxMonthlyAppointments));
    setMaxMonthlyReminders(String(plan.maxMonthlyReminders));
  }, [plan]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void onSave({
          name: name.trim() || plan.name,
          audience: audience.trim() || plan.audience,
          monthlyPrice: Math.max(0, Number(monthlyPrice) || 0),
          maxStaff: Math.max(1, Number(maxStaff) || 1),
          maxMonthlyAppointments: Math.max(1, Number(maxMonthlyAppointments) || 1),
          maxMonthlyReminders: Math.max(0, Number(maxMonthlyReminders) || 0),
        });
      }}
      className="card-flat p-6 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <input
            aria-label={`Nombre del plan ${plan.name}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full font-display text-lg font-bold text-[#141619] bg-transparent border-b border-transparent focus:border-[#e3e3de] focus:outline-none"
          />
          <input
            aria-label={`Descripción del plan ${plan.name}`}
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            className="w-full text-xs text-[#5c6066] bg-transparent border-b border-transparent focus:border-[#e3e3de] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => void onSave({ active: !plan.active })}
          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            plan.active
              ? 'border-[#e3e3de] bg-[#f6f6f3] text-[#16a34a]'
              : 'border-[#e3e3de] bg-white text-[#5c6066]'
          }`}
        >
          {plan.active ? 'Activo' : 'Pausado'}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-[#e3e3de] pt-4">
        <div>
          <label htmlFor={`plan-price-${plan.id}`} className="block text-xs font-medium text-[#141619]">
            Precio ({plan.currency})
          </label>
          <input
            id={`plan-price-${plan.id}`}
            type="number"
            min={0}
            value={monthlyPrice}
            onChange={(e) => setMonthlyPrice(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 font-mono-num text-sm"
          />
        </div>
        <div>
          <label htmlFor={`plan-staff-${plan.id}`} className="block text-xs font-medium text-[#141619]">
            Especialistas
          </label>
          <input
            id={`plan-staff-${plan.id}`}
            type="number"
            min={1}
            value={maxStaff}
            onChange={(e) => setMaxStaff(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 font-mono-num text-sm"
          />
        </div>
        <div>
          <label htmlFor={`plan-appts-${plan.id}`} className="block text-xs font-medium text-[#141619]">
            Citas / mes
          </label>
          <input
            id={`plan-appts-${plan.id}`}
            type="number"
            min={1}
            value={maxMonthlyAppointments}
            onChange={(e) => setMaxMonthlyAppointments(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 font-mono-num text-sm"
          />
        </div>
        <div>
          <label htmlFor={`plan-wa-${plan.id}`} className="block text-xs font-medium text-[#141619]">
            WhatsApp / mes
          </label>
          <input
            id={`plan-wa-${plan.id}`}
            type="number"
            min={0}
            value={maxMonthlyReminders}
            onChange={(e) => setMaxMonthlyReminders(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#e3e3de] px-3 py-2 font-mono-num text-sm"
          />
        </div>
      </div>

      <button
        type="submit"
        className="w-full rounded-lg border border-[#e3e3de] bg-white px-3 py-2 text-xs font-semibold text-[#141619] hover:border-[#181a1d] cursor-pointer"
      >
        Guardar plan
      </button>
    </form>
  );
}
