import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Appointment } from '../types';
import {
  buildFutureReminderSchedule,
  DEFAULT_NOTIFICATION_SETTINGS,
  type NotificationSettings,
} from '../utils/notificationLogic';

export const NOTIFICATION_CHANNEL_ID = 'turna-citas';

const SETTINGS_STORAGE_KEY = 'turna_notification_settings_v1';
const SENT_KEYS_STORAGE_KEY = 'turna_notification_sent_keys_v1';
const SCHEDULED_IDS_STORAGE_KEY = 'turna_android_scheduled_ids_v1';

export type AppNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function loadAllNotificationSettings(): Record<string, NotificationSettings> {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<NotificationSettings>>;
    const out: Record<string, NotificationSettings> = {};
    for (const [k, v] of Object.entries(parsed || {})) {
      if (!v) continue;
      const lead = v.leadMinutes === 15 || v.leadMinutes === 30 || v.leadMinutes === 60 || v.leadMinutes === 120
        ? v.leadMinutes
        : DEFAULT_NOTIFICATION_SETTINGS.leadMinutes;
      out[k] = {
        enabled: typeof v.enabled === 'boolean' ? v.enabled : DEFAULT_NOTIFICATION_SETTINGS.enabled,
        notifyOnNewBooking:
          typeof v.notifyOnNewBooking === 'boolean'
            ? v.notifyOnNewBooking
            : DEFAULT_NOTIFICATION_SETTINGS.notifyOnNewBooking,
        notifyUpcoming:
          typeof v.notifyUpcoming === 'boolean'
            ? v.notifyUpcoming
            : DEFAULT_NOTIFICATION_SETTINGS.notifyUpcoming,
        leadMinutes: lead,
        soundEnabled:
          typeof v.soundEnabled === 'boolean' ? v.soundEnabled : DEFAULT_NOTIFICATION_SETTINGS.soundEnabled,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function loadNotificationSettings(tenantId: string): NotificationSettings {
  const all = loadAllNotificationSettings();
  return all[tenantId] || { ...DEFAULT_NOTIFICATION_SETTINGS };
}

export function saveNotificationSettings(tenantId: string, settings: NotificationSettings): void {
  try {
    const all = loadAllNotificationSettings();
    all[tenantId] = settings;
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSentNotificationKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(SENT_KEYS_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(Array.isArray(arr) ? arr.slice(-400) : []);
  } catch {
    return new Set();
  }
}

export function markNotificationKeySent(key: string): void {
  try {
    const set = loadSentNotificationKeys();
    set.add(key);
    const trimmed = Array.from(set).slice(-400);
    localStorage.setItem(SENT_KEYS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

function loadScheduledIdsByTenant(): Record<string, number[]> {
  try {
    const raw = localStorage.getItem(SCHEDULED_IDS_STORAGE_KEY);
    if (!raw) return {};
    return (JSON.parse(raw) as Record<string, number[]>) || {};
  } catch {
    return {};
  }
}

function saveScheduledIdsByTenant(map: Record<string, number[]>): void {
  try {
    localStorage.setItem(SCHEDULED_IDS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function playNotificationChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [659.25, 880]; // E5 -> A5 soft chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.3);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Browser autoplay policies may block audio without user gesture
  }
}

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await LocalNotifications.createChannel({
      id: NOTIFICATION_CHANNEL_ID,
      name: 'Citas y recordatorios',
      description: 'Alertas cuando se agenda una cita o está por iniciar.',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  } catch {
    // Non-fatal on unsupported platforms
  }
}

export async function getNotificationPermissionState(): Promise<AppNotificationPermission> {
  if (isNativeApp()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as AppNotificationPermission;
}

export async function requestAppNotificationPermission(): Promise<AppNotificationPermission> {
  if (isNativeApp()) {
    try {
      await ensureAndroidNotificationChannel();
      const status = await LocalNotifications.requestPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result as AppNotificationPermission;
  } catch {
    return 'denied';
  }
}

export async function deliverImmediateNotification(params: {
  id: number;
  title: string;
  body: string;
  soundEnabled: boolean;
  tag?: string;
}): Promise<boolean> {
  if (params.soundEnabled) {
    playNotificationChime();
  }

  if (isNativeApp()) {
    try {
      await ensureAndroidNotificationChannel();
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return false;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: params.id,
            title: params.title,
            body: params.body,
            channelId: NOTIFICATION_CHANNEL_ID,
            schedule: { at: new Date(Date.now() + 400), allowWhileIdle: true },
            isExactNotification: false,
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(params.title, {
          body: params.body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: params.tag || `turna-${params.id}`,
        });
        return true;
      }
    }
    new Notification(params.title, {
      body: params.body,
      icon: '/pwa-192x192.png',
      tag: params.tag || `turna-${params.id}`,
    });
    return true;
  } catch {
    return false;
  }
}

export async function syncAndroidUpcomingReminders(
  tenantId: string,
  tenantName: string,
  appointments: Appointment[],
  settings: NotificationSettings,
): Promise<number> {
  if (!isNativeApp()) return 0;

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return 0;

    await ensureAndroidNotificationChannel();

    // Cancel previously scheduled alerts for this tenant so edits/cancellations stay in sync
    const map = loadScheduledIdsByTenant();
    const prevIds = map[tenantId] || [];
    if (prevIds.length > 0) {
      await LocalNotifications.cancel({
        notifications: prevIds.map((id) => ({ id })),
      });
    }

    const schedule = buildFutureReminderSchedule(tenantName, appointments, settings, new Date(), 40);
    if (schedule.length === 0) {
      map[tenantId] = [];
      saveScheduledIdsByTenant(map);
      return 0;
    }

    let allowExact = false;
    try {
      const exact = await LocalNotifications.checkExactNotificationSetting();
      allowExact = exact.exact_alarm === 'granted';
    } catch {
      allowExact = false;
    }

    await LocalNotifications.schedule({
      notifications: schedule.map((item) => ({
        id: item.notificationId,
        title: item.title,
        body: item.body,
        channelId: NOTIFICATION_CHANNEL_ID,
        schedule: { at: new Date(item.triggerAtMs), allowWhileIdle: true },
        isExactNotification: allowExact,
        extra: {
          tenantId: item.tenantId,
          appointmentId: item.appointmentId,
        },
      })),
    });

    map[tenantId] = schedule.map((s) => s.notificationId);
    saveScheduledIdsByTenant(map);
    return schedule.length;
  } catch {
    return 0;
  }
}
