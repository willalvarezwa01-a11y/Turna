import type { Appointment, Service, StaffMember, Tenant } from '../types';
import { isNativeApp } from './notifications';
import { normalizeBaseUrl, resolveSyncBaseUrl, type SyncedTenantPublicPayload } from '../utils/syncLogic';

const SYNC_SERVER_STORAGE_KEY = 'turna_sync_server_url_v1';
const DIRECT_ADMIN_TENANT_KEY = 'turna_apk_direct_admin_tenant_v1';

export function getSavedSyncServerUrl(): string {
  try {
    return localStorage.getItem(SYNC_SERVER_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setSavedSyncServerUrl(url: string): string {
  const normalized = normalizeBaseUrl(url);
  try {
    if (normalized) {
      localStorage.setItem(SYNC_SERVER_STORAGE_KEY, normalized);
    } else {
      localStorage.removeItem(SYNC_SERVER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export function getEffectiveSyncBaseUrl(): string {
  return resolveSyncBaseUrl({
    isNative: isNativeApp(),
    configuredUrl: typeof window !== 'undefined' ? getSavedSyncServerUrl() : '',
    windowOrigin: typeof window !== 'undefined' ? window.location.origin : '',
    envUrl: import.meta.env.VITE_SYNC_SERVER_URL,
  });
}

export function getDirectAdminTenantId(): string {
  try {
    return localStorage.getItem(DIRECT_ADMIN_TENANT_KEY) || '';
  } catch {
    return '';
  }
}

export function setDirectAdminTenantId(tenantId: string | null): void {
  try {
    if (tenantId) {
      localStorage.setItem(DIRECT_ADMIN_TENANT_KEY, tenantId);
    } else {
      localStorage.removeItem(DIRECT_ADMIN_TENANT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function pushAppointmentToCloudSync(
  tenantId: string,
  appointment: Appointment,
): Promise<boolean> {
  const baseUrl = getEffectiveSyncBaseUrl();
  if (!baseUrl) return false;
  try {
    const res = await fetch(`${baseUrl}/api/sync/tenants/${encodeURIComponent(tenantId)}/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(appointment),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function patchAppointmentInCloudSync(
  tenantId: string,
  appointmentId: string,
  patch: Partial<Pick<Appointment, 'status' | 'whatsappReminderSent' | 'whatsappReminderSentAt' | 'whatsappConfirmedByClient' | 'whatsappConfirmedAt'>>,
): Promise<boolean> {
  const baseUrl = getEffectiveSyncBaseUrl();
  if (!baseUrl) return false;
  try {
    const res = await fetch(
      `${baseUrl}/api/sync/tenants/${encodeURIComponent(tenantId)}/appointments/${encodeURIComponent(appointmentId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchTenantAppointmentsFromCloudSync(
  tenantId: string,
): Promise<Appointment[] | null> {
  const baseUrl = getEffectiveSyncBaseUrl();
  if (!baseUrl) return null;
  try {
    const res = await fetch(`${baseUrl}/api/sync/tenants/${encodeURIComponent(tenantId)}/appointments`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { appointments?: Appointment[] };
    return Array.isArray(json.appointments) ? json.appointments : [];
  } catch {
    return null;
  }
}

export async function pushPublicCatalogToCloudSync(
  tenant: Tenant,
  services: Service[],
  staff: StaffMember[],
): Promise<boolean> {
  const baseUrl = getEffectiveSyncBaseUrl();
  if (!baseUrl) return false;
  try {
    const res = await fetch(`${baseUrl}/api/sync/tenants/${encodeURIComponent(tenant.id)}/public`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenant, services, staff }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchPublicCatalogFromCloudSync(
  tenantId: string,
): Promise<SyncedTenantPublicPayload | null> {
  const baseUrl = getEffectiveSyncBaseUrl();
  if (!baseUrl) return null;
  try {
    const res = await fetch(`${baseUrl}/api/sync/tenants/${encodeURIComponent(tenantId)}/public`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      publicState?: {
        tenant: Partial<Tenant> & { id: string };
        services: Service[];
        staff: StaffMember[];
        updatedAt: string;
      } | null;
      occupiedSlots?: SyncedTenantPublicPayload['occupiedSlots'];
    };
    if (!json.publicState) return null;
    return {
      tenant: json.publicState.tenant,
      services: Array.isArray(json.publicState.services) ? json.publicState.services : [],
      staff: Array.isArray(json.publicState.staff) ? json.publicState.staff : [],
      occupiedSlots: Array.isArray(json.occupiedSlots) ? json.occupiedSlots : [],
      updatedAt: json.publicState.updatedAt,
    };
  } catch {
    return null;
  }
}

export function subscribeToTenantBookingStream(
  tenantId: string,
  callbacks: {
    onAppointmentEvent: (appointment: Appointment) => void;
    onConnectionChange: (connected: boolean) => void;
  },
): () => void {
  const baseUrl = getEffectiveSyncBaseUrl();
  if (!baseUrl || typeof EventSource === 'undefined') {
    callbacks.onConnectionChange(false);
    return () => {};
  }

  let closed = false;
  const source = new EventSource(`${baseUrl}/api/sync/tenants/${encodeURIComponent(tenantId)}/stream`);

  const handlePayload = (event: MessageEvent) => {
    try {
      const parsed = JSON.parse(event.data) as { appointment?: Appointment };
      if (parsed?.appointment?.id) {
        callbacks.onAppointmentEvent(parsed.appointment);
      }
    } catch {
      // Ignore malformed SSE event payload
    }
  };

  source.addEventListener('connected', () => {
    if (!closed) callbacks.onConnectionChange(true);
  });
  source.addEventListener('new_appointment', handlePayload as EventListener);
  source.addEventListener('appointment_updated', handlePayload as EventListener);
  source.onerror = () => {
    if (!closed) callbacks.onConnectionChange(false);
  };

  return () => {
    closed = true;
    source.close();
  };
}
