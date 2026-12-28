import type { Appointment, AppointmentStatus } from '../types';

export type NotificationLeadMinutes = 15 | 30 | 60 | 120;

export interface NotificationSettings {
  enabled: boolean;
  notifyOnNewBooking: boolean;
  notifyUpcoming: boolean;
  leadMinutes: NotificationLeadMinutes;
  soundEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: true,
  notifyOnNewBooking: true,
  notifyUpcoming: true,
  leadMinutes: 30,
  soundEnabled: true,
};

export const LEAD_MINUTES_OPTIONS: Array<{ value: NotificationLeadMinutes; label: string }> = [
  { value: 15, label: '15 min antes' },
  { value: 30, label: '30 min antes' },
  { value: 60, label: '1 hora antes' },
  { value: 120, label: '2 horas antes' },
];

export interface NotificationPayload {
  title: string;
  body: string;
}

export interface UpcomingNotificationCandidate {
  key: string;
  notificationId: number;
  appointmentId: string;
  tenantId: string;
  clientName: string;
  serviceName: string;
  staffName: string;
  date: string;
  time: string;
  triggerAtMs: number;
  appointmentStartMs: number;
  minutesUntilStart: number;
  status: AppointmentStatus;
  title: string;
  body: string;
}

const ACTIVE_ALERT_STATUSES = new Set<AppointmentStatus>(['pending', 'approved']);

/**
 * Generates a deterministic positive 31-bit integer ID compatible with Android
 * AlarmManager / Capacitor LocalNotifications.
 */
export function hashNotificationId(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const positive = Math.abs(hash % 2_000_000_000);
  return positive < 10_000 ? positive + 10_000 : positive;
}

export function buildNotificationKey(
  tenantId: string,
  appointmentId: string,
  date: string,
  time: string,
  leadMinutes: number,
): string {
  return `${tenantId}|${appointmentId}|${date}|${time}|${leadMinutes}`;
}

export function parseAppointmentDateTime(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
    return null;
  }
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  const parsed = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function buildNewBookingNotificationPayload(
  tenantName: string,
  appointment: Pick<Appointment, 'clientName' | 'serviceName' | 'staffName' | 'date' | 'time'>,
): NotificationPayload {
  return {
    title: `Nueva cita en ${tenantName}`,
    body: `${appointment.clientName} agendó ${appointment.serviceName} con ${appointment.staffName} el ${appointment.date} a las ${appointment.time}.`,
  };
}

export function buildUpcomingAppointmentNotificationPayload(
  tenantName: string,
  appointment: Pick<Appointment, 'clientName' | 'serviceName' | 'staffName' | 'date' | 'time'>,
  minutesUntilStart: number,
): NotificationPayload {
  const safeMinutes = Math.max(1, Math.round(minutesUntilStart));
  const timeText =
    safeMinutes >= 60
      ? `en ${Math.round(safeMinutes / 60)} h${safeMinutes % 60 >= 15 ? ` ${safeMinutes % 60} min` : ''}`
      : `en ${safeMinutes} min`;
  return {
    title: `Cita próxima (${timeText}) · ${tenantName}`,
    body: `${appointment.clientName} — ${appointment.serviceName} con ${appointment.staffName} a las ${appointment.time}.`,
  };
}

export function findDueUpcomingNotifications(
  tenantName: string,
  appointments: Appointment[],
  settings: NotificationSettings,
  alreadySentKeys: Set<string>,
  now: Date = new Date(),
): UpcomingNotificationCandidate[] {
  if (!settings.enabled || !settings.notifyUpcoming) return [];

  const nowMs = now.getTime();
  const windowEndMs = nowMs + settings.leadMinutes * 60_000;
  const due: UpcomingNotificationCandidate[] = [];

  for (const appt of appointments) {
    if (!ACTIVE_ALERT_STATUSES.has(appt.status)) continue;
    const startDate = parseAppointmentDateTime(appt.date, appt.time);
    if (!startDate) continue;
    const startMs = startDate.getTime();
    if (startMs <= nowMs || startMs > windowEndMs) continue;

    const key = buildNotificationKey(appt.tenantId, appt.id, appt.date, appt.time, settings.leadMinutes);
    if (alreadySentKeys.has(key)) continue;

    const minutesUntilStart = Math.max(1, Math.ceil((startMs - nowMs) / 60_000));
    const payload = buildUpcomingAppointmentNotificationPayload(tenantName, appt, minutesUntilStart);

    due.push({
      key,
      notificationId: hashNotificationId(key),
      appointmentId: appt.id,
      tenantId: appt.tenantId,
      clientName: appt.clientName,
      serviceName: appt.serviceName,
      staffName: appt.staffName,
      date: appt.date,
      time: appt.time,
      triggerAtMs: nowMs,
      appointmentStartMs: startMs,
      minutesUntilStart,
      status: appt.status,
      title: payload.title,
      body: payload.body,
    });
  }

  return due.sort((a, b) => a.appointmentStartMs - b.appointmentStartMs);
}

export function buildFutureReminderSchedule(
  tenantName: string,
  appointments: Appointment[],
  settings: NotificationSettings,
  now: Date = new Date(),
  maxCount = 40,
): UpcomingNotificationCandidate[] {
  if (!settings.enabled || !settings.notifyUpcoming) return [];

  const nowMs = now.getTime();
  const scheduled: UpcomingNotificationCandidate[] = [];

  for (const appt of appointments) {
    if (!ACTIVE_ALERT_STATUSES.has(appt.status)) continue;
    const startDate = parseAppointmentDateTime(appt.date, appt.time);
    if (!startDate) continue;
    const startMs = startDate.getTime();
    const triggerAtMs = startMs - settings.leadMinutes * 60_000;
    if (triggerAtMs <= nowMs + 5_000) continue;

    const key = buildNotificationKey(appt.tenantId, appt.id, appt.date, appt.time, settings.leadMinutes);
    const payload = buildUpcomingAppointmentNotificationPayload(tenantName, appt, settings.leadMinutes);

    scheduled.push({
      key,
      notificationId: hashNotificationId(key),
      appointmentId: appt.id,
      tenantId: appt.tenantId,
      clientName: appt.clientName,
      serviceName: appt.serviceName,
      staffName: appt.staffName,
      date: appt.date,
      time: appt.time,
      triggerAtMs,
      appointmentStartMs: startMs,
      minutesUntilStart: settings.leadMinutes,
      status: appt.status,
      title: payload.title,
      body: payload.body,
    });
  }

  return scheduled
    .sort((a, b) => a.triggerAtMs - b.triggerAtMs)
    .slice(0, Math.max(0, maxCount));
}

export function formatAlertTimeLabel(triggerAtMs: number): string {
  const date = new Date(triggerAtMs);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} · ${hh}:${min}`;
}
