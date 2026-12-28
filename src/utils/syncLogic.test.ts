import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PUBLISHED_SYNC_URL,
  mergeIncomingAppointments,
  normalizeBaseUrl,
  resolveSyncBaseUrl,
} from './syncLogic';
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
    date: '2026-12-29',
    time: '11:00',
    durationMin: 45,
    price: 350,
    notes: '',
    status: 'pending',
    confirmationToken: 'tok-1',
    whatsappReminderSent: false,
    whatsappConfirmedByClient: false,
    createdAt: '2026-12-28T10:00:00Z',
    updatedAt: '2026-12-28T10:00:00Z',
    ...overrides,
  };
}

test('normalizeBaseUrl strips trailing slashes and rejects non-http schemes', () => {
  assert.equal(normalizeBaseUrl('https://turna.app///'), 'https://turna.app');
  assert.equal(normalizeBaseUrl('javascript:alert(1)'), '');
  assert.equal(normalizeBaseUrl('  '), '');
});

test('resolveSyncBaseUrl picks origin on web and published/configured URL inside native APK', () => {
  assert.equal(
    resolveSyncBaseUrl({
      isNative: false,
      windowOrigin: 'https://mi-barberia.run.app/',
    }),
    'https://mi-barberia.run.app',
  );

  assert.equal(
    resolveSyncBaseUrl({
      isNative: true,
      windowOrigin: 'https://localhost',
    }),
    DEFAULT_PUBLISHED_SYNC_URL,
  );

  assert.equal(
    resolveSyncBaseUrl({
      isNative: true,
      configuredUrl: 'https://citas.mibarberia.mx/',
      windowOrigin: 'https://localhost',
    }),
    'https://citas.mibarberia.mx',
  );
});

test('mergeIncomingAppointments detects only truly new bookings and applies status updates', () => {
  const existing = [
    makeAppt({ id: 'apt-old', status: 'pending', createdAt: '2026-12-28T09:00:00Z', updatedAt: '2026-12-28T09:00:00Z' }),
  ];
  const knownLocalIds = new Set(['apt-old', 'apt-created-here']);

  const incoming = [
    makeAppt({ id: 'apt-old', status: 'approved', updatedAt: '2026-12-28T09:30:00Z' }),
    makeAppt({ id: 'apt-created-here', createdAt: '2026-12-28T10:05:00Z' }),
    makeAppt({ id: 'apt-from-web', clientName: 'Luis Pérez', createdAt: '2026-12-28T11:00:00Z' }),
  ];

  const res = mergeIncomingAppointments(existing, incoming, knownLocalIds);
  assert.equal(res.changed, true);
  assert.deepEqual(
    res.newlyArrived.map((a) => a.id),
    ['apt-from-web'],
  );
  assert.equal(res.merged.find((a) => a.id === 'apt-old')?.status, 'approved');
  assert.equal(res.merged[0].id, 'apt-from-web');
});
