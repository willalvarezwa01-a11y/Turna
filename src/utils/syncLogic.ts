import type { Appointment, Service, StaffMember, Tenant } from '../types';

export const DEFAULT_PUBLISHED_SYNC_URL =
  'https://ais-pre-ab65c432zningvhduostom-954706228774.us-east1.run.app';

export interface PublicSlotOccupancy {
  date: string;
  time: string;
  staffId: string;
  status: Appointment['status'];
}

export interface SyncedTenantPublicPayload {
  tenant: Partial<Tenant> & { id: string };
  services: Service[];
  staff: StaffMember[];
  occupiedSlots: PublicSlotOccupancy[];
  updatedAt: string;
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) return '';
  return trimmed;
}

export function resolveSyncBaseUrl(params: {
  isNative: boolean;
  configuredUrl?: string;
  windowOrigin?: string;
  envUrl?: string;
}): string {
  const configured = normalizeBaseUrl(params.configuredUrl || '');
  if (configured) return configured;

  const envUrl = normalizeBaseUrl(params.envUrl || '');
  if (params.isNative) {
    return envUrl || DEFAULT_PUBLISHED_SYNC_URL;
  }

  const origin = normalizeBaseUrl(params.windowOrigin || '');
  if (origin && !origin.startsWith('capacitor://') && origin !== 'https://localhost') {
    return origin;
  }

  return envUrl || DEFAULT_PUBLISHED_SYNC_URL;
}

export function mergeIncomingAppointments(
  existing: Appointment[],
  incoming: Appointment[],
  knownLocalIds: Set<string>,
): {
  merged: Appointment[];
  newlyArrived: Appointment[];
  changed: boolean;
} {
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return { merged: existing, newlyArrived: [], changed: false };
  }

  const byId = new Map<string, Appointment>();
  for (const item of existing) {
    if (item?.id) byId.set(item.id, item);
  }

  const newlyArrived: Appointment[] = [];
  let changed = false;

  for (const remote of incoming) {
    if (!remote?.id) continue;
    const prev = byId.get(remote.id);
    if (!prev) {
      byId.set(remote.id, remote);
      changed = true;
      if (!knownLocalIds.has(remote.id)) {
        newlyArrived.push(remote);
      }
      continue;
    }

    const remoteTime = Date.parse(remote.updatedAt || remote.createdAt || '') || 0;
    const prevTime = Date.parse(prev.updatedAt || prev.createdAt || '') || 0;
    if (
      remoteTime > prevTime ||
      remote.status !== prev.status ||
      remote.whatsappConfirmedByClient !== prev.whatsappConfirmedByClient ||
      remote.whatsappReminderSent !== prev.whatsappReminderSent
    ) {
      byId.set(remote.id, { ...prev, ...remote });
      changed = true;
    }
  }

  if (!changed) {
    return { merged: existing, newlyArrived: [], changed: false };
  }

  const merged = Array.from(byId.values()).sort((a, b) => {
    const tA = Date.parse(a.createdAt || '') || 0;
    const tB = Date.parse(b.createdAt || '') || 0;
    return tB - tA;
  });

  return { merged, newlyArrived, changed: true };
}
