import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFutureReminderSchedule,
  buildNewBookingNotificationPayload,
  buildNotificationKey,
  buildUpcomingAppointmentNotificationPayload,
  DEFAULT_NOTIFICATION_SETTINGS,
  findDueUpcomingNotifications,
  hashNotificationId,
  parseAppointmentDateTime,
} from './notificationLogic';
import type { Appointment } from '../types';

function makeAppt(overrides: Partial<Appointment>): Appointment {
  return {
    id: 'apt-1',
    tenantId: 'barberia-el-patron',
    clientUid: 'u1',
    clientName: 'Carlos Mendoza',
    clientPhone: '+52 55 1234 5678',
    serviceId: 'srv-1',
    serviceName: 'Corte Clásico',
    staffId: 'stf-1',
    staffName: 'Diego Herrera',
    date: '2026-12-28',
    time: '10:30',
    durationMin: 45,
    price: 350,
    notes: '',
    status: 'approved',
    confirmationToken: 'tok-1',
    whatsappReminderSent: false,
    whatsappConfirmedByClient: false,
    createdAt: '2026-12-28T08:00:00Z',
    updatedAt: '2026-12-28T08:00:00Z',
    ...overrides,
  };
}

test('hashNotificationId returns deterministic positive Android-safe IDs', () => {
  const a = hashNotificationId('barberia|apt-1|2026-12-28|10:30|30');
  const b = hashNotificationId('barberia|apt-1|2026-12-28|10:30|30');
  const c = hashNotificationId('barberia|apt-2|2026-12-28|10:30|30');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(a >= 10_000 && a < 2_000_000_000);
});

test('parseAppointmentDateTime parses valid local date/time and rejects invalid values', () => {
  const valid = parseAppointmentDateTime('2026-12-28', '14:45');
  assert.ok(valid);
  assert.equal(valid.getFullYear(), 2026);
  assert.equal(valid.getMonth(), 11);
  assert.equal(valid.getDate(), 28);
  assert.equal(valid.getHours(), 14);
  assert.equal(valid.getMinutes(), 45);

  assert.equal(parseAppointmentDateTime('2026-02-31', '10:00'), null);
  assert.equal(parseAppointmentDateTime('2026-12-28', '25:00'), null);
  assert.equal(parseAppointmentDateTime('invalid', '10:00'), null);
});

test('buildNewBookingNotificationPayload includes client, service, staff, date and time', () => {
  const payload = buildNewBookingNotificationPayload('Barbería El Patrón', makeAppt({}));
  assert.match(payload.title, /Barbería El Patrón/);
  assert.match(payload.body, /Carlos Mendoza/);
  assert.match(payload.body, /Corte Clásico/);
  assert.match(payload.body, /Diego Herrera/);
  assert.match(payload.body, /10:30/);
});

test('buildUpcomingAppointmentNotificationPayload formats minutes and hours cleanly', () => {
  const soon = buildUpcomingAppointmentNotificationPayload('El Patrón', makeAppt({}), 20);
  assert.match(soon.title, /20 min/);
  const hour = buildUpcomingAppointmentNotificationPayload('El Patrón', makeAppt({}), 60);
  assert.match(hour.title, /1 h/);
});

test('findDueUpcomingNotifications filters by status, lead window, and deduplication keys', () => {
  const now = new Date(2026, 11, 28, 10, 0, 0);
  const dueApproved = makeAppt({ id: 'due-ok', date: '2026-12-28', time: '10:25', status: 'approved' });
  const duePending = makeAppt({ id: 'due-pending', date: '2026-12-28', time: '10:30', status: 'pending' });
  const alreadySent = makeAppt({ id: 'sent', date: '2026-12-28', time: '10:15', status: 'approved' });
  const cancelled = makeAppt({ id: 'cancel', date: '2026-12-28', time: '10:15', status: 'cancelled' });
  const tooFar = makeAppt({ id: 'far', date: '2026-12-28', time: '12:00', status: 'approved' });
  const past = makeAppt({ id: 'past', date: '2026-12-28', time: '09:50', status: 'approved' });

  const sentSet = new Set([
    buildNotificationKey(alreadySent.tenantId, alreadySent.id, alreadySent.date, alreadySent.time, 30),
  ]);

  const result = findDueUpcomingNotifications(
    'Barbería El Patrón',
    [duePending, dueApproved, alreadySent, cancelled, tooFar, past],
    { ...DEFAULT_NOTIFICATION_SETTINGS, leadMinutes: 30 },
    sentSet,
    now,
  );

  assert.deepEqual(
    result.map((r) => r.appointmentId),
    ['due-ok', 'due-pending'],
  );
});

test('buildFutureReminderSchedule sorts upcoming alerts and respects maxCount and toggle', () => {
  const now = new Date(2026, 11, 28, 10, 0, 0);
  const a1 = makeAppt({ id: 'a1', date: '2026-12-28', time: '15:00' });
  const a2 = makeAppt({ id: 'a2', date: '2026-12-28', time: '11:30' });
  const a3 = makeAppt({ id: 'a3', date: '2026-12-28', time: '10:20' }); // trigger already in past for 30m lead
  const a4 = makeAppt({ id: 'a4', date: '2026-12-29', time: '09:00' });

  const schedule = buildFutureReminderSchedule(
    'Barbería El Patrón',
    [a1, a2, a3, a4],
    { ...DEFAULT_NOTIFICATION_SETTINGS, leadMinutes: 30 },
    now,
    2,
  );
  assert.deepEqual(
    schedule.map((s) => s.appointmentId),
    ['a2', 'a1'],
  );

  const disabled = buildFutureReminderSchedule(
    'Barbería El Patrón',
    [a1, a2, a4],
    { ...DEFAULT_NOTIFICATION_SETTINGS, notifyUpcoming: false },
    now,
  );
  assert.equal(disabled.length, 0);
});
