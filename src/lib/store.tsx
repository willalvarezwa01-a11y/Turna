import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  SUPER_ADMIN_EMAIL,
  testConnection,
} from './firebase';
import { createSeedData, HERO_IMAGES } from '../data/seedData';
import type {
  Appointment,
  AppointmentStatus,
  BusinessCategory,
  CanvasTone,
  ClientRecord,
  Payment,
  PaymentMethod,
  PaymentStatus,
  Plan,
  PlatformDataState,
  ReminderLog,
  Service,
  StaffMember,
  Subscription,
  SubscriptionStatus,
  Tenant,
} from '../types';
import {
  addMonthsToIsoDate,
  buildWhatsAppUrl,
  getOffsetIsoDate,
  isDueForReminder,
  renderWhatsAppMessage,
  slugifyTenantId,
} from '../utils/bookingLogic';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  buildNewBookingNotificationPayload,
  findDueUpcomingNotifications,
  hashNotificationId,
  type NotificationSettings,
} from '../utils/notificationLogic';
import {
  deliverImmediateNotification,
  ensureAndroidNotificationChannel,
  isNativeApp,
  loadAllNotificationSettings,
  loadSentNotificationKeys,
  markNotificationKeySent,
  saveNotificationSettings,
  syncAndroidUpcomingReminders,
} from './notifications';
import {
  fetchPublicCatalogFromCloudSync,
  fetchTenantAppointmentsFromCloudSync,
  getDirectAdminTenantId,
  getEffectiveSyncBaseUrl,
  patchAppointmentInCloudSync,
  pushAppointmentToCloudSync,
  pushPublicCatalogToCloudSync,
  setSavedSyncServerUrl,
  subscribeToTenantBookingStream,
} from './cloudSync';
import { mergeIncomingAppointments } from '../utils/syncLogic';

const STORAGE_KEY = 'turna_multitenant_state_v2';
const LEGACY_STORAGE_KEY = 'turna_multitenant_state_v1';
const REMOVED_LEGACY_DEMO_IDS = new Set(['velvet-nails-studio', 'estetica-aura']);

interface IntegrationsStatus {
  stripeLive: boolean;
  whatsappLive: boolean;
  appUrlConfigured: boolean;
}

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'error';
}

interface CreateAppointmentInput {
  tenantId: string;
  clientName: string;
  clientPhone: string;
  serviceId: string;
  staffId: string;
  date: string;
  time: string;
  notes: string;
}

interface CreateTenantInput {
  name: string;
  category: BusinessCategory;
  city: string;
  address: string;
  ownerEmail: string;
  whatsappNumber: string;
  planId: string;
  accentColor: string;
}

interface AppContextValue {
  data: PlatformDataState;
  activeTenantId: string;
  activeTenant: Tenant;
  setActiveTenantId: (tenantId: string) => void;
  user: User | null;
  authReady: boolean;
  isSuperAdmin: boolean;
  cloudSynced: boolean;
  integrations: IntegrationsStatus;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (text: string, tone?: 'success' | 'info' | 'error') => void;
  getNotificationSettings: (tenantId: string) => NotificationSettings;
  updateNotificationSettings: (tenantId: string, patch: Partial<NotificationSettings>) => void;
  sendTestNotification: (tenantId: string) => Promise<void>;
  liveSyncConnected: boolean;
  lastSyncAt: string | null;
  syncServerUrl: string;
  updateSyncServerUrl: (url: string) => void;
  setAdminReceiverActive: (active: boolean) => void;
  syncAppointmentsNow: (tenantId?: string) => Promise<void>;
  syncPublicTenantFromCloud: (tenantId: string) => Promise<void>;
  handleSignIn: () => Promise<void>;
  handleSignOut: () => Promise<void>;
  // Booking & Tenant Ops
  createAppointment: (input: CreateAppointmentInput) => Promise<Appointment>;
  updateAppointmentStatus: (tenantId: string, appointmentId: string, status: AppointmentStatus) => Promise<void>;
  dispatchWhatsAppReminder: (
    tenantId: string,
    appointmentId: string,
    mode?: 'manual' | 'auto',
    customMessage?: string,
  ) => Promise<ReminderLog | null>;
  setWhatsAppReminderSent: (tenantId: string, appointmentId: string, sent: boolean) => void;
  runTomorrowAutoReminders: (tenantId: string) => Promise<number>;
  confirmAppointmentByToken: (token: string) => Appointment | null;
  findAppointmentByToken: (token: string) => { tenant: Tenant; appointment: Appointment } | null;
  // Customization & Catalog
  updateTenantBranding: (tenantId: string, patch: Partial<Tenant>) => Promise<void>;
  addService: (tenantId: string, service: Omit<Service, 'id' | 'tenantId' | 'updatedAt' | 'active'>) => Promise<void>;
  toggleServiceActive: (tenantId: string, serviceId: string) => Promise<void>;
  deleteService: (tenantId: string, serviceId: string) => Promise<void>;
  addStaff: (tenantId: string, member: Omit<StaffMember, 'id' | 'tenantId' | 'updatedAt' | 'active'>) => Promise<void>;
  updateStaffAvatar: (tenantId: string, staffId: string, avatarUrl: string) => Promise<void>;
  toggleStaffActive: (tenantId: string, staffId: string) => Promise<void>;
  deleteStaff: (tenantId: string, staffId: string) => Promise<void>;
  addClient: (
    tenantId: string,
    input: { name: string; phone: string; totalVisits?: number; notes?: string },
  ) => Promise<void>;
  updateClientNote: (tenantId: string, clientId: string, notes: string) => Promise<void>;
  deleteClient: (tenantId: string, clientId: string) => Promise<void>;
  // Super Admin & Billing
  createTenant: (input: CreateTenantInput) => Promise<Tenant>;
  updateBusinessLicense: (
    tenantId: string,
    patch: {
      name: string;
      category: BusinessCategory;
      city: string;
      address: string;
      ownerEmail: string;
      whatsappNumber: string;
      planId: string;
      status: SubscriptionStatus;
      currentPeriodEnd: string;
      accentColor: string;
    },
  ) => Promise<void>;
  renewTenantLicense: (tenantId: string, months?: number) => Promise<void>;
  deleteTenant: (tenantId: string) => Promise<void>;
  updateSubscriptionStatus: (tenantId: string, status: SubscriptionStatus) => Promise<void>;
  changeTenantPlan: (tenantId: string, planId: string) => Promise<void>;
  createPlan: (input: {
    name: string;
    audience: string;
    monthlyPrice: number;
    maxStaff: number;
    maxMonthlyAppointments: number;
    maxMonthlyReminders: number;
  }) => Promise<Plan>;
  updatePlanPricing: (
    planId: string,
    patch: Partial<
      Pick<
        Plan,
        'name' | 'audience' | 'monthlyPrice' | 'maxStaff' | 'maxMonthlyAppointments' | 'maxMonthlyReminders' | 'active'
      >
    >,
  ) => Promise<void>;
  recordManualLicensePayment: (params: {
    tenantId: string;
    planId: string;
    amount: number;
    method: PaymentMethod;
    markPaid: boolean;
  }) => Promise<void>;
  processCheckoutPayment: (params: {
    tenantId: string;
    planId: string;
    method: PaymentMethod;
  }) => Promise<{ reference: string; status: PaymentStatus; speiClabe?: string; checkoutUrl?: string }>;
  updatePaymentStatus: (paymentId: string, status: PaymentStatus) => Promise<void>;
  resetDemoWorkspace: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const FALLBACK_EMPTY_TENANT = createSeedData().tenants[0];

function sanitizeLoadedState(parsed: PlatformDataState, stripLegacyDemos: boolean): PlatformDataState {
  const seed = createSeedData();
  const seedById = new Map(seed.tenants.map((t) => [t.id, t]));
  const tenants = parsed.tenants
    .filter((t) => Boolean(t?.id) && (!stripLegacyDemos || !REMOVED_LEGACY_DEMO_IDS.has(t.id)))
    .map((t) => {
      const fallback = seedById.get(t.id);
      return {
        ...t,
        logoUrl: t.logoUrl ?? fallback?.logoUrl ?? '',
        heroLayout: t.heroLayout ?? fallback?.heroLayout ?? 'split',
        banners: Array.isArray(t.banners) ? t.banners : fallback?.banners ?? [],
        galleryImages: Array.isArray(t.galleryImages) ? t.galleryImages : fallback?.galleryImages ?? [],
        visibleSections: t.visibleSections ?? fallback?.visibleSections ?? {
          showHero: true,
          showBanners: true,
          showServices: true,
          showStaff: true,
          showGallery: true,
          showHours: true,
          showWhatsapp: true,
        },
        whatsappNumber: t.whatsappNumber ?? fallback?.whatsappNumber ?? '',
        whatsappPhoneNumberId: t.whatsappPhoneNumberId ?? fallback?.whatsappPhoneNumberId ?? '',
      };
    });

  const validIds = new Set(tenants.map((t) => t.id));
  const databases: PlatformDataState['databases'] = {};
  const subscriptions: PlatformDataState['subscriptions'] = {};

  for (const id of validIds) {
    if (parsed.databases?.[id]) databases[id] = parsed.databases[id];
    if (parsed.subscriptions?.[id]) subscriptions[id] = parsed.subscriptions[id];
  }

  const payments = Array.isArray(parsed.payments)
    ? parsed.payments.filter((p) => !stripLegacyDemos || !REMOVED_LEGACY_DEMO_IDS.has(p.tenantId))
    : seed.payments;

  return {
    plans: Array.isArray(parsed.plans) && parsed.plans.length > 0 ? parsed.plans : seed.plans,
    tenants,
    databases,
    subscriptions,
    payments,
  };
}

function loadInitialState(): PlatformDataState {
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as PlatformDataState;
      if (parsed && Array.isArray(parsed.tenants) && parsed.databases) {
        return sanitizeLoadedState(parsed, false);
      }
    }
    const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1) as PlatformDataState;
      if (parsedV1 && Array.isArray(parsedV1.tenants) && parsedV1.databases) {
        return sanitizeLoadedState(parsedV1, true);
      }
    }
  } catch {
    // Fallback to clean deterministic seed
  }
  return createSeedData();
}

function makeShortToken(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<PlatformDataState>(loadInitialState);
  const [activeTenantId, setActiveTenantIdState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('negocio');
      const initial = loadInitialState();
      if (param && initial.tenants.some((t) => t.id === param)) {
        return param;
      }
    }
    return loadInitialState().tenants[0]?.id || 'barberia-el-patron';
  });
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [integrations, setIntegrations] = useState<IntegrationsStatus>({
    stripeLive: false,
    whatsappLive: false,
    appUrlConfigured: false,
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [liveSyncConnected, setLiveSyncConnected] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [syncServerUrl, setSyncServerUrlState] = useState<string>(() =>
    typeof window !== 'undefined' ? getEffectiveSyncBaseUrl() : '',
  );
  const [adminReceiverActive, setAdminReceiverActive] = useState<boolean>(() =>
    isNativeApp() || (typeof window !== 'undefined' && Boolean(getDirectAdminTenantId())),
  );
  const locallyCreatedIdsRef = useRef<Set<string>>(new Set());
  const latestDataRef = useRef<PlatformDataState>(data);
  latestDataRef.current = data;
  const [notificationSettingsMap, setNotificationSettingsMap] = useState<Record<string, NotificationSettings>>(
    () => (typeof window !== 'undefined' ? loadAllNotificationSettings() : {}),
  );

  const getNotificationSettings = useCallback(
    (tenantId: string): NotificationSettings => {
      return notificationSettingsMap[tenantId] || { ...DEFAULT_NOTIFICATION_SETTINGS };
    },
    [notificationSettingsMap],
  );

  const updateNotificationSettings = useCallback(
    (tenantId: string, patch: Partial<NotificationSettings>) => {
      setNotificationSettingsMap((prev) => {
        const current = prev[tenantId] || { ...DEFAULT_NOTIFICATION_SETTINGS };
        const next: NotificationSettings = { ...current, ...patch };
        saveNotificationSettings(tenantId, next);
        const tenant = data.tenants.find((t) => t.id === tenantId);
        const appts = data.databases[tenantId]?.appointments || [];
        if (tenant) {
          void syncAndroidUpcomingReminders(tenantId, tenant.name, appts, next);
        }
        return { ...prev, [tenantId]: next };
      });
    },
    [data.databases, data.tenants],
  );

  const notify = useCallback((text: string, tone: 'success' | 'info' | 'error' = 'success') => {
    const id = `tst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const sendTestNotification = useCallback(
    async (tenantId: string) => {
      const tenant = data.tenants.find((t) => t.id === tenantId);
      const settings = notificationSettingsMap[tenantId] || DEFAULT_NOTIFICATION_SETTINGS;
      const title = `Prueba de alerta · ${tenant?.name || 'Turna'}`;
      const body = 'Así recibirás los avisos de nuevas citas y recordatorios próximos.';
      const shownNativeOrWeb = await deliverImmediateNotification({
        id: hashNotificationId(`test-${tenantId}`),
        title,
        body,
        soundEnabled: settings.soundEnabled,
        tag: `turna-test-${tenantId}`,
      });
      notify(
        shownNativeOrWeb
          ? 'Notificación de prueba enviada.'
          : 'Aviso mostrado aquí (activa el permiso del dispositivo para verla fuera de la pantalla).',
        'info',
      );
    },
    [data.tenants, notificationSettingsMap, notify],
  );

  // Persist local workspace cleanly
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors
    }
  }, [data]);

  // Ensure Android notification channel & check upcoming appointment alerts every 30s
  useEffect(() => {
    void ensureAndroidNotificationChannel();

    const checkUpcoming = () => {
      const now = new Date();
      const sentKeys = loadSentNotificationKeys();
      for (const tenant of data.tenants) {
        const settings = notificationSettingsMap[tenant.id] || DEFAULT_NOTIFICATION_SETTINGS;
        const appts = data.databases[tenant.id]?.appointments || [];
        const due = findDueUpcomingNotifications(tenant.name, appts, settings, sentKeys, now);
        for (const item of due) {
          markNotificationKeySent(item.key);
          sentKeys.add(item.key);
          notify(`${item.title}: ${item.body}`, 'info');
          void deliverImmediateNotification({
            id: item.notificationId,
            title: item.title,
            body: item.body,
            soundEnabled: settings.soundEnabled,
            tag: `turna-upcoming-${item.appointmentId}`,
          });
        }
      }
    };

    checkUpcoming();
    const timer = window.setInterval(checkUpcoming, 30_000);
    return () => window.clearInterval(timer);
  }, [data.databases, data.tenants, notificationSettingsMap, notify]);

  // Keep Android scheduled local notifications synced when appointments change
  useEffect(() => {
    for (const tenant of data.tenants) {
      const settings = notificationSettingsMap[tenant.id] || DEFAULT_NOTIFICATION_SETTINGS;
      const appts = data.databases[tenant.id]?.appointments || [];
      void syncAndroidUpcomingReminders(tenant.id, tenant.name, appts, settings);
    }
  }, [data.databases, data.tenants, notificationSettingsMap]);

  // Startup Firestore connectivity check + server integration status
  useEffect(() => {
    void testConnection();
    fetch('/api/integrations/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) setIntegrations(json as IntegrationsStatus);
      })
      .catch(() => {
        // Offline or proxy unavailable
      });
  }, []);

  // Auth listener
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      setCloudSynced(Boolean(u && u.emailVerified));
    });
    return unsub;
  }, []);

  // Load any cloud-synced tenants owned by authenticated user (scoped & bounded)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !db) return;
    const firestore = db;
    let cancelled = false;
    (async () => {
      try {
        const tenantQuery = query(
          collection(firestore, 'tenants'),
          where('isActive', '==', true),
          limit(20),
        );
        const snap = await getDocs(tenantQuery);
        if (cancelled || snap.empty) return;
        const remoteTenants = snap.docs.map((d) => d.data() as Tenant);
        setData((prev) => {
          const merged = [...prev.tenants];
          const nextDbs = { ...prev.databases };
          for (const rt of remoteTenants) {
            if (!rt?.id || REMOVED_LEGACY_DEMO_IDS.has(rt.id)) continue;
            const idx = merged.findIndex((t) => t.id === rt.id);
            if (idx === -1) {
              merged.push(rt);
              nextDbs[rt.id] = nextDbs[rt.id] || {
                services: [],
                staff: [],
                appointments: [],
                reminderLogs: [],
                clients: [],
              };
            }
          }
          return { ...prev, tenants: merged, databases: nextDbs };
        });
      } catch (err) {
        console.info('Lectura inicial en la nube omitida:', err instanceof Error ? err.message : err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const isSuperAdmin = useMemo(() => {
    if (!user || !user.emailVerified) return false;
    return (user.email || '').toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
  }, [user]);

  const setActiveTenantId = useCallback((tenantId: string) => {
    setActiveTenantIdState(tenantId);
  }, []);

  const activeTenant = useMemo(() => {
    return data.tenants.find((t) => t.id === activeTenantId) || data.tenants[0] || FALLBACK_EMPTY_TENANT;
  }, [data.tenants, activeTenantId]);

  const updateSyncServerUrl = useCallback(
    (url: string) => {
      setSavedSyncServerUrl(url);
      const effective = getEffectiveSyncBaseUrl();
      setSyncServerUrlState(effective);
      notify(effective ? `Servidor conectado: ${effective}` : 'Usando servidor predeterminado de Turna.', 'info');
    },
    [notify],
  );

  const ingestRemoteAppointments = useCallback(
    (tenantId: string, incoming: Appointment[], notifyIncoming: boolean) => {
      if (!incoming || incoming.length === 0) return;

      const tenant = data.tenants.find((t) => t.id === tenantId);
      const tenantName = tenant?.name || 'Turna';
      const settings = notificationSettingsMap[tenantId] || DEFAULT_NOTIFICATION_SETTINGS;
      const sentKeys = loadSentNotificationKeys();

      const currentAppts = latestDataRef.current.databases[tenantId]?.appointments || [];
      const previewMerge = mergeIncomingAppointments(
        currentAppts,
        incoming,
        locallyCreatedIdsRef.current,
      );

      setData((prev) => {
        const dbSlice = prev.databases[tenantId] || {
          services: [],
          staff: [],
          appointments: [],
          reminderLogs: [],
          clients: [],
        };
        const res = mergeIncomingAppointments(
          dbSlice.appointments,
          incoming,
          locallyCreatedIdsRef.current,
        );
        if (!res.changed) return prev;

        // Ensure remote booking clients also appear in the tenant's frequent client directory
        const nextClients = [...dbSlice.clients];
        for (const appt of res.newlyArrived) {
          const cleanPhone = appt.clientPhone.replace(/[^\d]/g, '');
          const exists = nextClients.some((c) => c.phone.replace(/[^\d]/g, '') === cleanPhone);
          if (!exists) {
            nextClients.unshift({
              id: `cli-${makeShortToken()}`,
              tenantId,
              name: appt.clientName,
              phone: appt.clientPhone,
              totalVisits: 1,
              lastVisitDate: appt.date,
              notes: appt.notes.slice(0, 240),
              updatedAt: appt.updatedAt || appt.createdAt,
            });
          }
        }

        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              appointments: res.merged,
              clients: nextClients,
            },
          },
        };
      });

      if (notifyIncoming && previewMerge.newlyArrived.length > 0 && settings.enabled && settings.notifyOnNewBooking) {
        for (const appt of previewMerge.newlyArrived) {
          if (appt.status === 'cancelled' || appt.status === 'rejected') continue;
          const alertKey = `remote-new|${tenantId}|${appt.id}`;
          if (sentKeys.has(alertKey)) continue;
          markNotificationKeySent(alertKey);
          sentKeys.add(alertKey);

          const payload = buildNewBookingNotificationPayload(tenantName, appt);
          notify(`${payload.title}: ${payload.body}`, 'success');
          void deliverImmediateNotification({
            id: hashNotificationId(`new-${appt.id}`),
            title: payload.title,
            body: payload.body,
            soundEnabled: settings.soundEnabled,
            tag: `turna-new-${appt.id}`,
          });
        }
      }
    },
    [data.tenants, notificationSettingsMap, notify],
  );

  const syncAppointmentsNow = useCallback(
    async (tenantIdOverride?: string) => {
      const targetId = tenantIdOverride || activeTenant.id;
      if (!targetId) return;
      const remoteList = await fetchTenantAppointmentsFromCloudSync(targetId);
      if (remoteList) {
        setLastSyncAt(new Date().toISOString());
        ingestRemoteAppointments(targetId, remoteList, true);
      }
    },
    [activeTenant.id, ingestRemoteAppointments],
  );

  const syncPublicTenantFromCloud = useCallback(async (tenantId: string) => {
    const publicData = await fetchPublicCatalogFromCloudSync(tenantId);
    if (!publicData) return;

    setData((prev) => {
      const existingTenant = prev.tenants.find((t) => t.id === tenantId);
      const existingDb = prev.databases[tenantId];
      if (!existingTenant || !existingDb) return prev;

      // Update slot occupancy without wiping locally created items
      const occupiedAsPlaceholders: Appointment[] = publicData.occupiedSlots.map((slot, idx) => ({
        id: `slot-${tenantId}-${slot.date}-${slot.time}-${slot.staffId}-${idx}`,
        tenantId,
        clientUid: 'reserved',
        clientName: 'Horario ocupado',
        clientPhone: '+520000000000',
        serviceId: existingDb.services[0]?.id || 'srv',
        serviceName: 'Cita reservada',
        staffId: slot.staffId,
        staffName: '',
        date: slot.date,
        time: slot.time,
        durationMin: existingTenant.slotMinutes || 45,
        price: 0,
        notes: '',
        status: slot.status,
        confirmationToken: `slot-${idx}`,
        whatsappReminderSent: false,
        whatsappConfirmedByClient: false,
        createdAt: publicData.updatedAt,
        updatedAt: publicData.updatedAt,
      }));

      const nonSlotAppts = existingDb.appointments.filter((a) => !a.id.startsWith(`slot-${tenantId}-`));
      const uniquePlaceholders = occupiedAsPlaceholders.filter(
        (p) =>
          !nonSlotAppts.some(
            (a) =>
              a.date === p.date &&
              a.time === p.time &&
              a.staffId === p.staffId &&
              (a.status === 'pending' || a.status === 'approved'),
          ),
      );

      const remoteTime = Date.parse(publicData.updatedAt || '') || 0;
      const localTime = Date.parse(existingTenant.updatedAt || '') || 0;
      const shouldUpdateCatalog = remoteTime > localTime;

      return {
        ...prev,
        tenants: shouldUpdateCatalog
          ? prev.tenants.map((t) => (t.id === tenantId ? { ...t, ...publicData.tenant, id: tenantId } : t))
          : prev.tenants,
        databases: {
          ...prev.databases,
          [tenantId]: {
            ...existingDb,
            services:
              shouldUpdateCatalog && publicData.services.length > 0 ? publicData.services : existingDb.services,
            staff: shouldUpdateCatalog && publicData.staff.length > 0 ? publicData.staff : existingDb.staff,
            appointments: [...nonSlotAppts, ...uniquePlaceholders],
          },
        },
      };
    });
  }, []);

  // Real-time SSE + periodic fallback sync for APK / Business Admin device
  useEffect(() => {
    const shouldListen = adminReceiverActive || isNativeApp();
    if (!shouldListen || !activeTenant.id) {
      setLiveSyncConnected(false);
      return;
    }

    const tenantId = activeTenant.id;
    void syncAppointmentsNow(tenantId);

    const unsubscribeStream = subscribeToTenantBookingStream(tenantId, {
      onAppointmentEvent: (appt) => {
        setLastSyncAt(new Date().toISOString());
        ingestRemoteAppointments(tenantId, [appt], true);
      },
      onConnectionChange: (connected) => {
        setLiveSyncConnected(connected);
      },
    });

    const intervalId = window.setInterval(() => {
      void syncAppointmentsNow(tenantId);
    }, 12_000);

    const onResume = () => {
      if (document.visibilityState === 'visible') {
        void syncAppointmentsNow(tenantId);
      }
    };
    window.addEventListener('focus', onResume);
    document.addEventListener('visibilitychange', onResume);

    return () => {
      unsubscribeStream();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [activeTenant.id, adminReceiverActive, ingestRemoteAppointments, syncAppointmentsNow, syncServerUrl]);

  // Firestore real-time appointment listener when signed in as verified tenant owner
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !db) return;
    if (activeTenant.ownerUid !== user.uid) return;

    const apptsPath = `tenants/${activeTenant.id}/appointments`;
    const liveQuery = query(collection(db, 'tenants', activeTenant.id, 'appointments'), limit(50));

    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        const remote = snapshot.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const normalizeTs = (v: unknown): string => {
            if (typeof v === 'string') return v;
            if (v && typeof (v as { toDate?: () => Date }).toDate === 'function') {
              return (v as { toDate: () => Date }).toDate().toISOString();
            }
            return new Date().toISOString();
          };
          return {
            ...(raw as unknown as Appointment),
            id: String(raw.id || d.id),
            createdAt: normalizeTs(raw.createdAt),
            updatedAt: normalizeTs(raw.updatedAt),
          };
        });
        ingestRemoteAppointments(activeTenant.id, remote, true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, apptsPath);
      },
    );

    return unsubscribe;
  }, [activeTenant.id, activeTenant.ownerUid, authReady, ingestRemoteAppointments, user]);

  const handleSignIn = useCallback(async () => {
    try {
      const signed = await signInWithGoogle();
      notify(`Sesión iniciada como ${signed.displayName || signed.email}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.', 'error');
    }
  }, [notify]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    notify('Sesión cerrada.', 'info');
  }, [notify]);

  const createAppointment = useCallback(
    async (input: CreateAppointmentInput): Promise<Appointment> => {
      const tenantDb = data.databases[input.tenantId];
      const service = tenantDb?.services.find((s) => s.id === input.serviceId);
      const staff = tenantDb?.staff.find((s) => s.id === input.staffId);
      if (!service || !staff) {
        throw new Error('El servicio o especialista seleccionado no existe en este negocio.');
      }

      const nowIso = new Date().toISOString();
      const id = `apt-${makeShortToken()}`;
      locallyCreatedIdsRef.current.add(id);
      markNotificationKeySent(`remote-new|${input.tenantId}|${id}`);

      const appointment: Appointment = {
        id,
        tenantId: input.tenantId,
        clientUid: user?.uid || `guest-${makeShortToken()}`,
        clientName: input.clientName.trim().slice(0, 100),
        clientPhone: input.clientPhone.trim().slice(0, 24),
        serviceId: service.id,
        serviceName: service.name,
        staffId: staff.id,
        staffName: staff.name,
        date: input.date,
        time: input.time,
        durationMin: service.durationMin,
        price: service.price,
        notes: input.notes.trim().slice(0, 300),
        status: 'pending',
        confirmationToken: `cfm-${makeShortToken()}`,
        whatsappReminderSent: false,
        whatsappConfirmedByClient: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setData((prev) => {
        const dbSlice = prev.databases[input.tenantId] || {
          services: [],
          staff: [],
          appointments: [],
          reminderLogs: [],
          clients: [],
        };
        const existingClient = dbSlice.clients.find(
          (c) => c.phone.replace(/[^\d]/g, '') === appointment.clientPhone.replace(/[^\d]/g, ''),
        );
        const updatedClients: ClientRecord[] = existingClient
          ? dbSlice.clients.map((c) =>
              c.id === existingClient.id
                ? { ...c, totalVisits: c.totalVisits + 1, lastVisitDate: appointment.date, updatedAt: nowIso }
                : c,
            )
          : [
              {
                id: `cli-${makeShortToken()}`,
                tenantId: input.tenantId,
                name: appointment.clientName,
                phone: appointment.clientPhone,
                totalVisits: 1,
                lastVisitDate: appointment.date,
                notes: appointment.notes.slice(0, 240),
                updatedAt: nowIso,
              },
              ...dbSlice.clients,
            ];

        return {
          ...prev,
          databases: {
            ...prev.databases,
            [input.tenantId]: {
              ...dbSlice,
              appointments: [appointment, ...dbSlice.appointments],
              clients: updatedClients,
            },
          },
        };
      });

      // Push booking to real-time Web->APK sync server so owner APK receives live notification
      void pushAppointmentToCloudSync(input.tenantId, appointment);

      // Mirror to Firestore when signed in with verified account and tenant exists
      if (user && user.emailVerified && db) {
        const docPath = `tenants/${input.tenantId}/appointments/${appointment.id}`;
        try {
          await setDoc(doc(db, 'tenants', input.tenantId, 'appointments', appointment.id), {
            ...appointment,
            clientUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.info('Cita guardada en espacio local:', docPath, err instanceof Error ? err.message : '');
        }
      }

      notify('Cita solicitada. Queda pendiente de aprobación por el negocio.');
      const tenant = data.tenants.find((t) => t.id === input.tenantId);
      const settings = notificationSettingsMap[input.tenantId] || DEFAULT_NOTIFICATION_SETTINGS;
      if (settings.enabled && settings.notifyOnNewBooking && (adminReceiverActive || isNativeApp())) {
        const payload = buildNewBookingNotificationPayload(tenant?.name || 'Turna', appointment);
        void deliverImmediateNotification({
          id: hashNotificationId(`new-${appointment.id}`),
          title: payload.title,
          body: payload.body,
          soundEnabled: settings.soundEnabled,
          tag: `turna-new-${appointment.id}`,
        });
      }
      return appointment;
    },
    [adminReceiverActive, data.databases, data.tenants, notificationSettingsMap, notify, user],
  );

  const updateAppointmentStatus = useCallback(
    async (tenantId: string, appointmentId: string, status: AppointmentStatus) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const dbSlice = prev.databases[tenantId];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              appointments: dbSlice.appointments.map((a) =>
                a.id === appointmentId ? { ...a, status, updatedAt: nowIso } : a,
              ),
            },
          },
        };
      });

      void patchAppointmentInCloudSync(tenantId, appointmentId, { status });

      if (user && user.emailVerified && db) {
        const path = `tenants/${tenantId}/appointments/${appointmentId}`;
        try {
          await updateDoc(doc(db, 'tenants', tenantId, 'appointments', appointmentId), {
            status,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          if (err instanceof Error && err.message.includes('permission')) {
            handleFirestoreError(err, OperationType.UPDATE, path);
          }
        }
      }

      const labels: Record<AppointmentStatus, string> = {
        approved: 'Cita aprobada. Ya puedes avisar al cliente por WhatsApp cuando gustes.',
        rejected: 'Cita rechazada.',
        completed: 'Cita marcada como completada.',
        cancelled: 'Cita cancelada.',
        pending: 'Cita regresada a pendiente.',
      };
      notify(labels[status], status === 'rejected' || status === 'cancelled' ? 'info' : 'success');
    },
    [notify, user],
  );

  const dispatchWhatsAppReminder = useCallback(
    async (
      tenantId: string,
      appointmentId: string,
      _mode: 'manual' | 'auto' = 'manual',
      customMessage?: string,
    ): Promise<ReminderLog | null> => {
      const tenant = data.tenants.find((t) => t.id === tenantId);
      const appt = data.databases[tenantId]?.appointments.find((a) => a.id === appointmentId);
      if (!tenant || !appt) return null;

      const confirmLink = `${window.location.origin}/confirmar/${encodeURIComponent(appt.confirmationToken)}`;
      const trimmedCustom = customMessage?.trim();
      const message =
        trimmedCustom && trimmedCustom.length > 0
          ? trimmedCustom
          : renderWhatsAppMessage(tenant.whatsappReminderTemplate, {
              cliente: appt.clientName,
              negocio: tenant.name,
              servicio: appt.serviceName,
              especialista: appt.staffName,
              fecha: appt.date,
              hora: appt.time,
              linkConfirmacion: confirmLink,
            });

      const channel: ReminderLog['channel'] = 'whatsapp_link';
      const deliveryStatus: ReminderLog['deliveryStatus'] = 'sent';
      const whatsappUrl = buildWhatsAppUrl(appt.clientPhone, message);
      const sentAt = new Date().toISOString();

      const log: ReminderLog = {
        id: `log-${makeShortToken()}`,
        tenantId,
        appointmentId,
        clientName: appt.clientName,
        clientPhone: appt.clientPhone,
        channel,
        deliveryStatus,
        messagePreview: message.slice(0, 550),
        whatsappUrl,
        sentAt,
      };

      setData((prev) => {
        const dbSlice = prev.databases[tenantId];
        const sub = prev.subscriptions[tenantId];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              appointments: dbSlice.appointments.map((a) =>
                a.id === appointmentId
                  ? { ...a, whatsappReminderSent: true, whatsappReminderSentAt: sentAt, updatedAt: sentAt }
                  : a,
              ),
              reminderLogs: [log, ...dbSlice.reminderLogs],
            },
          },
          subscriptions: sub
            ? {
                ...prev.subscriptions,
                [tenantId]: {
                  ...sub,
                  remindersUsedThisMonth: sub.remindersUsedThisMonth + 1,
                  updatedAt: sentAt,
                },
              }
            : prev.subscriptions,
        };
      });

      return log;
    },
    [data.databases, data.tenants],
  );

  const setWhatsAppReminderSent = useCallback(
    (tenantId: string, appointmentId: string, sent: boolean) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const dbSlice = prev.databases[tenantId];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              appointments: dbSlice.appointments.map((a) =>
                a.id === appointmentId
                  ? {
                      ...a,
                      whatsappReminderSent: sent,
                      whatsappReminderSentAt: sent ? nowIso : undefined,
                      updatedAt: nowIso,
                    }
                  : a,
              ),
            },
          },
        };
      });
      notify(sent ? 'Cita marcada como mensaje enviado.' : 'Cita marcada como pendiente de mensaje.', 'info');
    },
    [notify],
  );

  const runTomorrowAutoReminders = useCallback(
    async (tenantId: string): Promise<number> => {
      const dbSlice = data.databases[tenantId];
      if (!dbSlice) return 0;
      const due = dbSlice.appointments.filter((a) => isDueForReminder(a, new Date(), 1));
      if (due.length === 0) {
        notify('No hay citas aprobadas pendientes de mensaje para mañana.', 'info');
        return 0;
      }
      for (const appt of due) {
        await dispatchWhatsAppReminder(tenantId, appt.id, 'manual');
      }
      notify(`Se marcaron ${due.length} mensaje${due.length > 1 ? 's' : ''} como enviados.`);
      return due.length;
    },
    [data.databases, dispatchWhatsAppReminder, notify],
  );

  const findAppointmentByToken = useCallback(
    (token: string): { tenant: Tenant; appointment: Appointment } | null => {
      for (const tenant of data.tenants) {
        const dbSlice = data.databases[tenant.id];
        const appt = dbSlice?.appointments.find((a) => a.confirmationToken === token);
        if (appt) return { tenant, appointment: appt };
      }
      return null;
    },
    [data.databases, data.tenants],
  );

  const confirmAppointmentByToken = useCallback(
    (token: string): Appointment | null => {
      const match = findAppointmentByToken(token);
      if (!match) return null;
      const nowIso = new Date().toISOString();
      const updated: Appointment = {
        ...match.appointment,
        whatsappConfirmedByClient: true,
        whatsappConfirmedAt: nowIso,
        updatedAt: nowIso,
      };
      setData((prev) => {
        const dbSlice = prev.databases[match.tenant.id];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [match.tenant.id]: {
              ...dbSlice,
              appointments: dbSlice.appointments.map((a) => (a.id === updated.id ? updated : a)),
              reminderLogs: [
                {
                  id: `log-${makeShortToken()}`,
                  tenantId: match.tenant.id,
                  appointmentId: updated.id,
                  clientName: updated.clientName,
                  clientPhone: updated.clientPhone,
                  channel: 'whatsapp_link',
                  deliveryStatus: 'confirmed',
                  messagePreview: `${updated.clientName} confirmó su asistencia desde el enlace.`,
                  sentAt: nowIso,
                },
                ...dbSlice.reminderLogs,
              ],
            },
          },
        };
      });
      notify('¡Asistencia confirmada! El negocio ya recibió tu respuesta.');
      void patchAppointmentInCloudSync(match.tenant.id, updated.id, {
        whatsappConfirmedByClient: true,
        whatsappConfirmedAt: nowIso,
      });
      return updated;
    },
    [findAppointmentByToken, notify],
  );

  const updateTenantBranding = useCallback(
    async (tenantId: string, patch: Partial<Tenant>) => {
      const nowIso = new Date().toISOString();
      const targetTenant = data.tenants.find((t) => t.id === tenantId);
      const dbSlice = data.databases[tenantId];
      if (targetTenant && dbSlice) {
        void pushPublicCatalogToCloudSync(
          { ...targetTenant, ...patch, updatedAt: nowIso },
          dbSlice.services,
          dbSlice.staff,
        );
      }
      setData((prev) => ({
        ...prev,
        tenants: prev.tenants.map((t) => (t.id === tenantId ? { ...t, ...patch, updatedAt: nowIso } : t)),
      }));
      notify('Personalización guardada y aplicada al portal del negocio.');
    },
    [data.databases, data.tenants, notify],
  );

  const addService = useCallback(
    async (tenantId: string, service: Omit<Service, 'id' | 'tenantId' | 'updatedAt' | 'active'>) => {
      const nowIso = new Date().toISOString();
      const next: Service = {
        ...service,
        id: `srv-${makeShortToken()}`,
        tenantId,
        active: true,
        updatedAt: nowIso,
      };
      setData((prev) => {
        const dbSlice = prev.databases[tenantId];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              services: [next, ...dbSlice.services],
            },
          },
        };
      });
      notify(`Servicio "${service.name}" agregado.`);
    },
    [notify],
  );

  const toggleServiceActive = useCallback(async (tenantId: string, serviceId: string) => {
    setData((prev) => {
      const dbSlice = prev.databases[tenantId];
      if (!dbSlice) return prev;
      return {
        ...prev,
        databases: {
          ...prev.databases,
          [tenantId]: {
            ...dbSlice,
            services: dbSlice.services.map((s) => (s.id === serviceId ? { ...s, active: !s.active } : s)),
          },
        },
      };
    });
  }, []);

  const deleteService = useCallback(
    async (tenantId: string, serviceId: string) => {
      setData((prev) => {
        const dbSlice = prev.databases[tenantId];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              services: dbSlice.services.filter((s) => s.id !== serviceId),
            },
          },
        };
      });
      notify('Servicio eliminado del catálogo.', 'info');
    },
    [notify],
  );

  const addStaff = useCallback(
    async (tenantId: string, member: Omit<StaffMember, 'id' | 'tenantId' | 'updatedAt' | 'active'>) => {
      const nowIso = new Date().toISOString();
      const next: StaffMember = {
        ...member,
        id: `stf-${makeShortToken()}`,
        tenantId,
        active: true,
        updatedAt: nowIso,
      };
      setData((prev) => {
        const dbSlice = prev.databases[tenantId];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              staff: [...dbSlice.staff, next],
            },
          },
        };
      });
      notify(`Especialista "${member.name}" agregado.`);
    },
    [notify],
  );

  const updateStaffAvatar = useCallback(
    async (tenantId: string, staffId: string, avatarUrl: string) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const dbSlice = prev.databases[tenantId];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              staff: dbSlice.staff.map((m) =>
                m.id === staffId ? { ...m, avatarUrl, updatedAt: nowIso } : m,
              ),
            },
          },
        };
      });
      notify(avatarUrl ? 'Foto del especialista actualizada.' : 'Foto del especialista eliminada.');
    },
    [notify],
  );

  const toggleStaffActive = useCallback(async (tenantId: string, staffId: string) => {
    setData((prev) => {
      const dbSlice = prev.databases[tenantId];
      if (!dbSlice) return prev;
      return {
        ...prev,
        databases: {
          ...prev.databases,
          [tenantId]: {
            ...dbSlice,
            staff: dbSlice.staff.map((m) => (m.id === staffId ? { ...m, active: !m.active } : m)),
          },
        },
      };
    });
  }, []);

  const deleteStaff = useCallback(
    async (tenantId: string, staffId: string) => {
      setData((prev) => {
        const dbSlice = prev.databases[tenantId];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              staff: dbSlice.staff.filter((m) => m.id !== staffId),
            },
          },
        };
      });
      notify('Especialista eliminado del equipo.', 'info');
    },
    [notify],
  );

  const addClient = useCallback(
    async (
      tenantId: string,
      input: { name: string; phone: string; totalVisits?: number; notes?: string },
    ) => {
      const nowIso = new Date().toISOString();
      const todayIso = getOffsetIsoDate(0);
      const next: ClientRecord = {
        id: `cli-${makeShortToken()}`,
        tenantId,
        name: input.name.trim(),
        phone: input.phone.trim(),
        totalVisits: Math.max(0, Math.floor(Number(input.totalVisits ?? 1) || 0)),
        lastVisitDate: todayIso,
        notes: (input.notes || '').trim().slice(0, 240),
        updatedAt: nowIso,
      };
      setData((prev) => {
        const dbSlice = prev.databases[tenantId];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              clients: [next, ...dbSlice.clients],
            },
          },
        };
      });
      notify(`Cliente "${next.name}" agregado.`);
    },
    [notify],
  );

  const updateClientNote = useCallback(
    async (tenantId: string, clientId: string, notes: string) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const dbSlice = prev.databases[tenantId];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              clients: dbSlice.clients.map((c) =>
                c.id === clientId ? { ...c, notes: notes.slice(0, 240), updatedAt: nowIso } : c,
              ),
            },
          },
        };
      });
      notify('Nota de cliente actualizada.');
    },
    [notify],
  );

  const deleteClient = useCallback(
    async (tenantId: string, clientId: string) => {
      setData((prev) => {
        const dbSlice = prev.databases[tenantId];
        if (!dbSlice) return prev;
        return {
          ...prev,
          databases: {
            ...prev.databases,
            [tenantId]: {
              ...dbSlice,
              clients: dbSlice.clients.filter((c) => c.id !== clientId),
            },
          },
        };
      });
      notify('Cliente eliminado del directorio.', 'info');
    },
    [notify],
  );

  const createTenant = useCallback(
    async (input: CreateTenantInput): Promise<Tenant> => {
      const baseSlug = slugifyTenantId(input.name) || 'nuevo-negocio';
      const exists = data.tenants.some((t) => t.id === baseSlug);
      const id = exists ? `${baseSlug}-${Math.random().toString(36).slice(2, 5)}` : baseSlug;
      const nowIso = new Date().toISOString();
      const plan = data.plans.find((p) => p.id === input.planId) || data.plans[0];
      const namespace = `db_${id.replace(/-/g, '_')}_${String(data.tenants.length + 1).padStart(2, '0')}`;
      const canvasTone: CanvasTone = input.category === 'unas' ? 'stone' : input.category === 'estetica' ? 'pearl' : 'alabaster';

      const newTenant: Tenant = {
        id,
        databaseNamespace: namespace,
        ownerUid: user?.uid || `owner_${id.replace(/-/g, '_')}`,
        name: input.name.trim(),
        category: input.category,
        city: input.city.trim() || 'Ciudad de México',
        address: input.address.trim() || 'Dirección por configurar',
        tagline: 'Reservas en línea con aprobación inmediata y atención por WhatsApp.',
        welcomeMessage: 'Selecciona un servicio, especialista y horario disponible. Te confirmamos por WhatsApp.',
        logoUrl: '',
        heroImageUrl: HERO_IMAGES[input.category],
        heroLayout: 'split',
        banners: [],
        galleryImages: [],
        visibleSections: {
          showHero: true,
          showBanners: true,
          showServices: true,
          showStaff: true,
          showGallery: true,
          showHours: true,
          showWhatsapp: true,
        },
        accentColor: /^#[0-9a-fA-F]{6}$/.test(input.accentColor) ? input.accentColor : '#181a1d',
        canvasTone,
        openTime: '09:00',
        closeTime: '19:00',
        slotMinutes: 45,
        whatsappBusinessLabel: input.name.trim(),
        whatsappNumber: input.whatsappNumber.trim(),
        whatsappPhoneNumberId: '',
        whatsappReminderTemplate:
          'Hola {{cliente}}, te recordamos tu cita en {{negocio}} para {{servicio}} con {{especialista}} el {{fecha}} a las {{hora}}. Confirma aquí: {{link_confirmacion}}',
        autoReminderHoursBefore: 24,
        autoReminderEnabled: false,
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const defaultService: Service = {
        id: `srv-${makeShortToken()}`,
        tenantId: id,
        name:
          input.category === 'barberia'
            ? 'Corte Clásico'
            : input.category === 'unas'
              ? 'Manicura en Gel'
              : 'Servicio Principal',
        category: 'General',
        durationMin: 45,
        price: 420,
        description: 'Servicio inicial creado al aprovisionar la base independiente del negocio.',
        active: true,
        updatedAt: nowIso,
      };

      const defaultStaff: StaffMember = {
        id: `stf-${makeShortToken()}`,
        tenantId: id,
        name: 'Especialista Principal',
        role: 'Titular',
        specialty: 'Atención general',
        avatarUrl: '',
        active: true,
        updatedAt: nowIso,
      };

      const newSub: Subscription = {
        tenantId: id,
        tenantName: newTenant.name,
        ownerUid: newTenant.ownerUid,
        ownerEmail: input.ownerEmail.trim() || `admin@${id}.mx`,
        planId: plan.id,
        status: 'trial',
        monthlyPrice: plan.monthlyPrice,
        currency: plan.currency,
        currentPeriodEnd: getOffsetIsoDate(14),
        remindersUsedThisMonth: 0,
        updatedAt: nowIso,
      };

      setData((prev) => ({
        ...prev,
        tenants: [...prev.tenants, newTenant],
        databases: {
          ...prev.databases,
          [id]: {
            services: [defaultService],
            staff: [defaultStaff],
            appointments: [],
            reminderLogs: [],
            clients: [],
          },
        },
        subscriptions: {
          ...prev.subscriptions,
          [id]: newSub,
        },
      }));

      notify(`Negocio "${newTenant.name}" creado con base independiente (${namespace}).`);
      return newTenant;
    },
    [data.plans, data.tenants, notify, user],
  );

  const updateBusinessLicense = useCallback(
    async (
      tenantId: string,
      patch: {
        name: string;
        category: BusinessCategory;
        city: string;
        address: string;
        ownerEmail: string;
        whatsappNumber: string;
        planId: string;
        status: SubscriptionStatus;
        currentPeriodEnd: string;
        accentColor: string;
      },
    ) => {
      const nowIso = new Date().toISOString();
      const plan = data.plans.find((p) => p.id === patch.planId);
      setData((prev) => {
        const sub = prev.subscriptions[tenantId];
        return {
          ...prev,
          tenants: prev.tenants.map((t) =>
            t.id === tenantId
              ? {
                  ...t,
                  name: patch.name.trim(),
                  category: patch.category,
                  city: patch.city.trim() || 'Ciudad de México',
                  address: patch.address.trim() || 'Dirección por configurar',
                  whatsappNumber: patch.whatsappNumber.trim(),
                  whatsappBusinessLabel: patch.name.trim(),
                  accentColor: /^#[0-9a-fA-F]{6}$/.test(patch.accentColor) ? patch.accentColor : t.accentColor,
                  isActive: patch.status !== 'suspended',
                  updatedAt: nowIso,
                }
              : t,
          ),
          subscriptions: sub
            ? {
                ...prev.subscriptions,
                [tenantId]: {
                  ...sub,
                  tenantName: patch.name.trim(),
                  ownerEmail: patch.ownerEmail.trim(),
                  planId: plan ? plan.id : sub.planId,
                  monthlyPrice: plan ? plan.monthlyPrice : sub.monthlyPrice,
                  currency: plan ? plan.currency : sub.currency,
                  status: patch.status,
                  currentPeriodEnd: patch.currentPeriodEnd,
                  updatedAt: nowIso,
                },
              }
            : prev.subscriptions,
        };
      });
      notify(`Negocio y licencia de "${patch.name.trim()}" actualizados.`);
    },
    [data.plans, notify],
  );

  const renewTenantLicense = useCallback(
    async (tenantId: string, months = 1) => {
      const nowIso = new Date().toISOString();
      const todayIso = getOffsetIsoDate(0);
      let nextDate = todayIso;
      setData((prev) => {
        const sub = prev.subscriptions[tenantId];
        if (!sub) return prev;
        const base = sub.currentPeriodEnd > todayIso ? sub.currentPeriodEnd : todayIso;
        nextDate = addMonthsToIsoDate(base, months);
        return {
          ...prev,
          tenants: prev.tenants.map((t) =>
            t.id === tenantId ? { ...t, isActive: true, updatedAt: nowIso } : t,
          ),
          subscriptions: {
            ...prev.subscriptions,
            [tenantId]: {
              ...sub,
              status: 'active',
              currentPeriodEnd: nextDate,
              updatedAt: nowIso,
            },
          },
        };
      });
      notify(`Licencia renovada hasta ${nextDate}.`);
    },
    [notify],
  );

  const deleteTenant = useCallback(
    async (tenantId: string) => {
      const target = data.tenants.find((t) => t.id === tenantId);
      setData((prev) => {
        const remaining = prev.tenants.filter((t) => t.id !== tenantId);
        const nextDbs = { ...prev.databases };
        const nextSubs = { ...prev.subscriptions };
        delete nextDbs[tenantId];
        delete nextSubs[tenantId];
        return {
          ...prev,
          tenants: remaining,
          databases: nextDbs,
          subscriptions: nextSubs,
          payments: prev.payments.filter((p) => p.tenantId !== tenantId),
        };
      });
      if (activeTenantId === tenantId) {
        const next = data.tenants.find((t) => t.id !== tenantId);
        if (next) setActiveTenantIdState(next.id);
      }
      notify(
        target ? `Negocio "${target.name}" y su licencia eliminados.` : 'Negocio eliminado.',
        'info',
      );
    },
    [activeTenantId, data.tenants, notify],
  );

  const updateSubscriptionStatus = useCallback(
    async (tenantId: string, status: SubscriptionStatus) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const sub = prev.subscriptions[tenantId];
        if (!sub) return prev;
        return {
          ...prev,
          tenants: prev.tenants.map((t) =>
            t.id === tenantId ? { ...t, isActive: status !== 'suspended', updatedAt: nowIso } : t,
          ),
          subscriptions: {
            ...prev.subscriptions,
            [tenantId]: { ...sub, status, updatedAt: nowIso },
          },
        };
      });
      notify(
        status === 'suspended'
          ? 'Licencia suspendida. El portal público quedó pausado.'
          : 'Estado de licencia actualizado.',
        status === 'suspended' ? 'info' : 'success',
      );
    },
    [notify],
  );

  const changeTenantPlan = useCallback(
    async (tenantId: string, planId: string) => {
      const plan = data.plans.find((p) => p.id === planId);
      if (!plan) return;
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const sub = prev.subscriptions[tenantId];
        if (!sub) return prev;
        return {
          ...prev,
          subscriptions: {
            ...prev.subscriptions,
            [tenantId]: {
              ...sub,
              planId: plan.id,
              monthlyPrice: plan.monthlyPrice,
              currency: plan.currency,
              updatedAt: nowIso,
            },
          },
        };
      });
      notify(`Plan actualizado a ${plan.name}.`);
    },
    [data.plans, notify],
  );

  const createPlan = useCallback(
    async (input: {
      name: string;
      audience: string;
      monthlyPrice: number;
      maxStaff: number;
      maxMonthlyAppointments: number;
      maxMonthlyReminders: number;
    }): Promise<Plan> => {
      const nowIso = new Date().toISOString();
      const baseSlug = slugifyTenantId(input.name) || `plan-${Date.now().toString(36)}`;
      const exists = data.plans.some((p) => p.id === baseSlug);
      const id = exists ? `${baseSlug}-${Math.random().toString(36).slice(2, 5)}` : baseSlug;
      const nextPlan: Plan = {
        id,
        name: input.name.trim(),
        audience: input.audience.trim() || 'Para negocios en crecimiento',
        monthlyPrice: Math.max(0, Math.round(input.monthlyPrice)),
        currency: 'MXN',
        maxStaff: Math.max(1, Math.round(input.maxStaff)),
        maxMonthlyAppointments: Math.max(1, Math.round(input.maxMonthlyAppointments)),
        maxMonthlyReminders: Math.max(0, Math.round(input.maxMonthlyReminders)),
        customDomainEnabled: true,
        active: true,
        updatedAt: nowIso,
      };
      setData((prev) => ({
        ...prev,
        plans: [...prev.plans, nextPlan],
      }));
      notify(`Plan "${nextPlan.name}" creado.`);
      return nextPlan;
    },
    [data.plans, notify],
  );

  const updatePlanPricing = useCallback(
    async (
      planId: string,
      patch: Partial<
        Pick<
          Plan,
          'name' | 'audience' | 'monthlyPrice' | 'maxStaff' | 'maxMonthlyAppointments' | 'maxMonthlyReminders' | 'active'
        >
      >,
    ) => {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        plans: prev.plans.map((p) => (p.id === planId ? { ...p, ...patch, updatedAt: nowIso } : p)),
      }));
      notify('Tarifas y límites del plan actualizados.');
    },
    [notify],
  );

  const recordManualLicensePayment = useCallback(
    async (params: {
      tenantId: string;
      planId: string;
      amount: number;
      method: PaymentMethod;
      markPaid: boolean;
    }) => {
      const tenant = data.tenants.find((t) => t.id === params.tenantId);
      const sub = data.subscriptions[params.tenantId];
      const plan = data.plans.find((p) => p.id === params.planId);
      if (!tenant || !sub || !plan) {
        throw new Error('Negocio o plan no encontrado.');
      }
      const nowIso = new Date().toISOString();
      const reference = `TRN-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
      const payment: Payment = {
        id: `pay-${makeShortToken()}`,
        tenantId: tenant.id,
        tenantName: tenant.name,
        ownerUid: sub.ownerUid,
        planId: plan.id,
        amount: Math.max(1, Math.round(params.amount)),
        currency: plan.currency,
        method: params.method,
        status: params.markPaid ? 'paid' : 'pending',
        reference,
        createdAt: nowIso,
      };
      const todayIso = getOffsetIsoDate(0);
      const nextEnd = params.markPaid
        ? addMonthsToIsoDate(sub.currentPeriodEnd > todayIso ? sub.currentPeriodEnd : todayIso, 1)
        : sub.currentPeriodEnd;

      setData((prev) => ({
        ...prev,
        payments: [payment, ...prev.payments],
        tenants: params.markPaid
          ? prev.tenants.map((t) => (t.id === tenant.id ? { ...t, isActive: true, updatedAt: nowIso } : t))
          : prev.tenants,
        subscriptions: {
          ...prev.subscriptions,
          [tenant.id]: {
            ...sub,
            planId: plan.id,
            monthlyPrice: plan.monthlyPrice,
            status: params.markPaid ? 'active' : sub.status,
            currentPeriodEnd: nextEnd,
            updatedAt: nowIso,
          },
        },
      }));
      notify(
        params.markPaid
          ? `Cobro ${reference} acreditado y licencia renovada hasta ${nextEnd}.`
          : `Cobro ${reference} registrado como pendiente.`,
      );
    },
    [data.plans, data.subscriptions, data.tenants, notify],
  );

  const processCheckoutPayment = useCallback(
    async (params: { tenantId: string; planId: string; method: PaymentMethod }) => {
      const tenant = data.tenants.find((t) => t.id === params.tenantId);
      const plan = data.plans.find((p) => p.id === params.planId);
      const sub = data.subscriptions[params.tenantId];
      if (!tenant || !plan || !sub) {
        throw new Error('Negocio o plan no encontrado.');
      }

      const res = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: tenant.id,
          tenantName: tenant.name,
          planId: plan.id,
          method: params.method,
          ownerEmail: sub.ownerEmail,
          overrideAmount: plan.monthlyPrice,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        reference: string;
        status: PaymentStatus;
        speiClabe?: string;
        checkoutUrl?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'No se pudo procesar el pago.');
      }

      const nowIso = new Date().toISOString();
      const payment: Payment = {
        id: `pay-${makeShortToken()}`,
        tenantId: tenant.id,
        tenantName: tenant.name,
        ownerUid: sub.ownerUid,
        planId: plan.id,
        amount: plan.monthlyPrice,
        currency: plan.currency,
        method: params.method,
        status: json.status,
        reference: json.reference,
        createdAt: nowIso,
      };

      const nextEnd = addMonthsToIsoDate(
        sub.currentPeriodEnd > getOffsetIsoDate(0) ? sub.currentPeriodEnd : getOffsetIsoDate(0),
        1,
      );

      setData((prev) => ({
        ...prev,
        payments: [payment, ...prev.payments],
        tenants:
          json.status === 'paid'
            ? prev.tenants.map((t) => (t.id === tenant.id ? { ...t, isActive: true, updatedAt: nowIso } : t))
            : prev.tenants,
        subscriptions: {
          ...prev.subscriptions,
          [tenant.id]: {
            ...sub,
            planId: plan.id,
            monthlyPrice: plan.monthlyPrice,
            currency: plan.currency,
            status: json.status === 'paid' ? 'active' : sub.status,
            currentPeriodEnd: json.status === 'paid' ? nextEnd : sub.currentPeriodEnd,
            updatedAt: nowIso,
          },
        },
      }));

      notify(
        json.status === 'paid'
          ? `Pago confirmado (${json.reference}). Licencia activa hasta ${nextEnd}.`
          : `Referencia SPEI generada (${json.reference}). Aprueba el pago en Licencias al recibir transferencia.`,
      );
      return {
        reference: json.reference,
        status: json.status,
        speiClabe: json.speiClabe,
        checkoutUrl: json.checkoutUrl,
      };
    },
    [data.plans, data.subscriptions, data.tenants, notify],
  );

  const updatePaymentStatus = useCallback(
    async (paymentId: string, status: PaymentStatus) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const pay = prev.payments.find((p) => p.id === paymentId);
        if (!pay) return prev;
        const sub = prev.subscriptions[pay.tenantId];
        const nextEnd =
          status === 'paid' && sub
            ? addMonthsToIsoDate(
                sub.currentPeriodEnd > getOffsetIsoDate(0) ? sub.currentPeriodEnd : getOffsetIsoDate(0),
                1,
              )
            : sub?.currentPeriodEnd;

        return {
          ...prev,
          payments: prev.payments.map((p) => (p.id === paymentId ? { ...p, status } : p)),
          tenants:
            status === 'paid'
              ? prev.tenants.map((t) => (t.id === pay.tenantId ? { ...t, isActive: true, updatedAt: nowIso } : t))
              : prev.tenants,
          subscriptions:
            sub && status === 'paid' && nextEnd
              ? {
                  ...prev.subscriptions,
                  [pay.tenantId]: {
                    ...sub,
                    status: 'active',
                    currentPeriodEnd: nextEnd,
                    updatedAt: nowIso,
                  },
                }
              : prev.subscriptions,
        };
      });
      notify(status === 'paid' ? 'Pago acreditado y licencia renovada.' : 'Estado de pago actualizado.');
    },
    [notify],
  );

  const resetDemoWorkspace = useCallback(() => {
    const fresh = createSeedData();
    setData(fresh);
    setActiveTenantIdState(fresh.tenants[0]?.id || '');
    notify('Datos de demostración restablecidos.', 'info');
  }, [notify]);

  const value = useMemo<AppContextValue>(
    () => ({
      data,
      activeTenantId: activeTenant.id,
      activeTenant,
      setActiveTenantId,
      user,
      authReady,
      isSuperAdmin,
      cloudSynced,
      integrations,
      toasts,
      dismissToast,
      notify,
      getNotificationSettings,
      updateNotificationSettings,
      sendTestNotification,
      liveSyncConnected,
      lastSyncAt,
      syncServerUrl,
      updateSyncServerUrl,
      setAdminReceiverActive,
      syncAppointmentsNow,
      syncPublicTenantFromCloud,
      handleSignIn,
      handleSignOut,
      createAppointment,
      updateAppointmentStatus,
      dispatchWhatsAppReminder,
      setWhatsAppReminderSent,
      runTomorrowAutoReminders,
      confirmAppointmentByToken,
      findAppointmentByToken,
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
      createTenant,
      updateBusinessLicense,
      renewTenantLicense,
      deleteTenant,
      updateSubscriptionStatus,
      changeTenantPlan,
      createPlan,
      updatePlanPricing,
      recordManualLicensePayment,
      processCheckoutPayment,
      updatePaymentStatus,
      resetDemoWorkspace,
    }),
    [
      data,
      activeTenant,
      setActiveTenantId,
      user,
      authReady,
      isSuperAdmin,
      cloudSynced,
      integrations,
      toasts,
      dismissToast,
      notify,
      getNotificationSettings,
      updateNotificationSettings,
      sendTestNotification,
      liveSyncConnected,
      lastSyncAt,
      syncServerUrl,
      updateSyncServerUrl,
      setAdminReceiverActive,
      syncAppointmentsNow,
      syncPublicTenantFromCloud,
      handleSignIn,
      handleSignOut,
      createAppointment,
      updateAppointmentStatus,
      dispatchWhatsAppReminder,
      setWhatsAppReminderSent,
      runTomorrowAutoReminders,
      confirmAppointmentByToken,
      findAppointmentByToken,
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
      createTenant,
      updateBusinessLicense,
      renewTenantLicense,
      deleteTenant,
      updateSubscriptionStatus,
      changeTenantPlan,
      createPlan,
      updatePlanPricing,
      recordManualLicensePayment,
      processCheckoutPayment,
      updatePaymentStatus,
      resetDemoWorkspace,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
