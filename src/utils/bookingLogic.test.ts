import test from 'node:test';
import assert from 'node:assert/strict';
import {
  slugifyTenantId,
  sanitizePhoneForWhatsApp,
  isValidPhoneInput,
  generateTimeSlots,
  isDueForReminder,
  renderWhatsAppMessage,
  buildWhatsAppUrl,
  calculateTenantMetrics,
  calculateSaasMetrics,
  validateBookingForm,
  getOffsetIsoDate,
  addMonthsToIsoDate,
  parseAppRoute,
  buildTenantUrls,
  isAuthorizedLicensesEmail,
  validateLicensesSetupForm,
  isValidWhatsAppPhoneNumberId,
  buildBusinessDirectChatUrl,
  isLicenseExpired,
  filterBusinessLicenses,
  isValidImageSource,
  reorderListItem,
  getEffectiveSiteSections,
  resolveWhatsAppPresetTemplate,
  getUpcomingWhatsAppQueue,
} from './bookingLogic';
import type { Appointment, Payment, Subscription } from '../types';

test('slugifyTenantId creates safe isolated database slugs', () => {
  assert.equal(slugifyTenantId('Barbería El Patrón!'), 'barberia-el-patron');
  assert.equal(slugifyTenantId('  Uñas & Estética Aura  '), 'unas-estetica-aura');
});

test('phone sanitization and validation handle MX/international formats', () => {
  assert.equal(sanitizePhoneForWhatsApp('+52 (55) 1234-5678'), '525512345678');
  assert.equal(isValidPhoneInput('+52 55 1234 5678'), true);
  assert.equal(isValidPhoneInput('123'), false);
  assert.equal(isValidPhoneInput('abc-phone'), false);
});

test('generateTimeSlots computes exact schedule boundaries', () => {
  const slots = generateTimeSlots('09:00', '12:00', 60);
  assert.deepEqual(slots, ['09:00', '10:00', '11:00']);
  assert.deepEqual(generateTimeSlots('18:00', '09:00', 30), []);
});

test('isDueForReminder selects only approved unreminded appointments for tomorrow', () => {
  const now = new Date(2026, 11, 24, 10, 0, 0);
  const tomorrow = getOffsetIsoDate(1, now);
  const today = getOffsetIsoDate(0, now);

  assert.equal(
    isDueForReminder(
      { date: tomorrow, time: '11:00', status: 'approved', whatsappReminderSent: false },
      now,
    ),
    true,
  );
  assert.equal(
    isDueForReminder(
      { date: tomorrow, time: '11:00', status: 'pending', whatsappReminderSent: false },
      now,
    ),
    false,
  );
  assert.equal(
    isDueForReminder(
      { date: tomorrow, time: '11:00', status: 'approved', whatsappReminderSent: true },
      now,
    ),
    false,
  );
  assert.equal(
    isDueForReminder(
      { date: today, time: '11:00', status: 'approved', whatsappReminderSent: false },
      now,
    ),
    false,
  );
});

test('renderWhatsAppMessage and buildWhatsAppUrl inject all variables safely', () => {
  const msg = renderWhatsAppMessage(
    'Hola {{cliente}}, tu cita en {{negocio}} para {{servicio}} con {{especialista}} es el {{fecha}} a las {{hora}}. Confirma: {{link_confirmacion}}',
    {
      cliente: 'Mateo',
      negocio: 'Barbería El Patrón',
      servicio: 'Corte Clásico',
      especialista: 'Diego',
      fecha: '2026-12-25',
      hora: '12:00',
      linkConfirmacion: 'https://example.com/?confirmar=tok123',
    },
  );
  assert.match(msg, /Mateo/);
  assert.match(msg, /Barbería El Patrón/);
  assert.match(msg, /tok123/);
  const url = buildWhatsAppUrl('+52 55 9876 5432', msg);
  assert.ok(url.startsWith('https://wa.me/525598765432?text='));
});

test('calculateTenantMetrics computes confirmation rate and revenue accurately', () => {
  const appts: Appointment[] = [
    {
      id: 'a1',
      tenantId: 't1',
      clientUid: 'u1',
      clientName: 'Ana',
      clientPhone: '5511112222',
      serviceId: 's1',
      serviceName: 'Gelish',
      staffId: 'st1',
      staffName: 'Camila',
      date: '2026-12-25',
      time: '10:00',
      durationMin: 45,
      price: 380,
      notes: '',
      status: 'approved',
      confirmationToken: 't1',
      whatsappReminderSent: true,
      whatsappConfirmedByClient: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'a2',
      tenantId: 't1',
      clientUid: 'u2',
      clientName: 'Luis',
      clientPhone: '5533334444',
      serviceId: 's2',
      serviceName: 'Pedicure',
      staffId: 'st1',
      staffName: 'Camila',
      date: '2026-12-25',
      time: '11:00',
      durationMin: 60,
      price: 450,
      notes: '',
      status: 'pending',
      confirmationToken: 't2',
      whatsappReminderSent: false,
      whatsappConfirmedByClient: false,
      createdAt: '',
      updatedAt: '',
    },
  ];
  const m = calculateTenantMetrics(appts);
  assert.equal(m.pending, 1);
  assert.equal(m.approved, 1);
  assert.equal(m.projectedRevenue, 380);
  assert.equal(m.confirmationRate, 100);
});

test('calculateSaasMetrics aggregates MRR and license statuses', () => {
  const subs: Subscription[] = [
    {
      tenantId: 'a',
      tenantName: 'A',
      ownerUid: 'u1',
      ownerEmail: 'a@x.com',
      planId: 'profesional',
      status: 'active',
      monthlyPrice: 999,
      currency: 'MXN',
      currentPeriodEnd: '2027-01-24',
      remindersUsedThisMonth: 12,
      updatedAt: '',
    },
    {
      tenantId: 'b',
      tenantName: 'B',
      ownerUid: 'u2',
      ownerEmail: 'b@x.com',
      planId: 'basico',
      status: 'trial',
      monthlyPrice: 499,
      currency: 'MXN',
      currentPeriodEnd: '2027-01-05',
      remindersUsedThisMonth: 2,
      updatedAt: '',
    },
  ];
  const pays: Payment[] = [
    {
      id: 'p1',
      tenantId: 'a',
      tenantName: 'A',
      ownerUid: 'u1',
      planId: 'profesional',
      amount: 999,
      currency: 'MXN',
      method: 'stripe_card',
      status: 'paid',
      reference: 'TRN-001',
      createdAt: '',
    },
  ];
  const res = calculateSaasMetrics(subs, pays);
  assert.equal(res.activeCount, 1);
  assert.equal(res.trialCount, 1);
  assert.equal(res.mrr, 999);
  assert.equal(res.collectedRevenue, 999);
});

test('validateBookingForm rejects incomplete or invalid fields', () => {
  assert.ok(
    validateBookingForm({
      clientName: 'A',
      clientPhone: '5512345678',
      serviceId: 's1',
      staffId: 'st1',
      date: '2026-12-25',
      time: '10:00',
      notes: '',
    }),
  );
  assert.equal(
    validateBookingForm({
      clientName: 'Carlos Mendoza',
      clientPhone: '+52 55 1234 5678',
      serviceId: 's1',
      staffId: 'st1',
      date: '2026-12-25',
      time: '10:00',
      notes: 'Fade bajo',
    }),
    null,
  );
});

test('addMonthsToIsoDate advances billing renewal date', () => {
  assert.equal(addMonthsToIsoDate('2026-12-15', 1), '2027-01-15');
});

test('parseAppRoute resolves unique business portals, isolated admin panels, licenses, and confirmation tokens', () => {
  const known = ['barberia-el-patron', 'velvet-nails-studio', 'estetica-aura'];
  assert.deepEqual(parseAppRoute('/', '', known), { view: 'hub' });
  assert.deepEqual(parseAppRoute('/licencias', '', known), { view: 'super_admin' });
  assert.deepEqual(parseAppRoute('/barberia-el-patron', '', known), {
    view: 'client',
    tenantId: 'barberia-el-patron',
  });
  assert.deepEqual(parseAppRoute('/velvet-nails-studio/admin', '', known), {
    view: 'business_admin',
    tenantId: 'velvet-nails-studio',
  });
  assert.deepEqual(parseAppRoute('/', '?negocio=estetica-aura&vista=negocio', known), {
    view: 'business_admin',
    tenantId: 'estetica-aura',
  });
  assert.deepEqual(parseAppRoute('/confirmar/tok123', '', known), {
    view: 'confirm',
    token: 'tok123',
  });
});

test('buildTenantUrls generates clean isolated booking and admin links', () => {
  const urls = buildTenantUrls('https://turna.app/', 'velvet-nails-studio');
  assert.equal(urls.bookingUrl, 'https://turna.app/velvet-nails-studio');
  assert.equal(urls.adminUrl, 'https://turna.app/velvet-nails-studio/admin');
  assert.equal(urls.licensesUrl, 'https://turna.app/licencias');
});

test('isAuthorizedLicensesEmail restricts access strictly to the configured email', () => {
  assert.equal(
    isAuthorizedLicensesEmail('Will.Alvarez.WA01@gmail.com ', 'will.alvarez.wa01@gmail.com'),
    true,
  );
  assert.equal(
    isAuthorizedLicensesEmail('otro@correo.com', 'will.alvarez.wa01@gmail.com'),
    false,
  );
  assert.equal(
    isAuthorizedLicensesEmail('', 'will.alvarez.wa01@gmail.com'),
    false,
  );
});

test('validateLicensesSetupForm enforces valid email, optional restriction, and matching password', () => {
  assert.ok(
    validateLicensesSetupForm({
      email: 'correo-invalido',
      password: 'password123',
      confirmPassword: 'password123',
    }),
  );
  assert.ok(
    validateLicensesSetupForm({
      email: 'otro@correo.com',
      password: 'password123',
      confirmPassword: 'password123',
      allowedEmail: 'admin@turna.app',
    }),
  );
  assert.ok(
    validateLicensesSetupForm({
      email: 'admin@turna.app',
      password: '123',
      confirmPassword: '123',
    }),
  );
  assert.ok(
    validateLicensesSetupForm({
      email: 'admin@turna.app',
      password: 'password123',
      confirmPassword: 'password456',
    }),
  );
  assert.equal(
    validateLicensesSetupForm({
      email: 'admin@turna.app',
      password: 'password123',
      confirmPassword: 'password123',
    }),
    null,
  );
});

test('isValidWhatsAppPhoneNumberId accepts empty or numeric Meta phone IDs only', () => {
  assert.equal(isValidWhatsAppPhoneNumberId(''), true);
  assert.equal(isValidWhatsAppPhoneNumberId(' 109823746512345 '), true);
  assert.equal(isValidWhatsAppPhoneNumberId('123'), false);
  assert.equal(isValidWhatsAppPhoneNumberId('abc12345'), false);
});

test('buildBusinessDirectChatUrl builds clean per-business wa.me chat links', () => {
  assert.equal(
    buildBusinessDirectChatUrl('+52 55 4890 1122', 'Hola Barbería El Patrón'),
    'https://wa.me/525548901122?text=Hola%20Barber%C3%ADa%20El%20Patr%C3%B3n',
  );
  assert.equal(buildBusinessDirectChatUrl('+52 33 1902 4410'), 'https://wa.me/523319024410');
  assert.equal(buildBusinessDirectChatUrl('invalid'), null);
});

test('isLicenseExpired detects dates strictly prior to today', () => {
  assert.equal(isLicenseExpired('2026-12-23', '2026-12-24'), true);
  assert.equal(isLicenseExpired('2026-12-24', '2026-12-24'), false);
  assert.equal(isLicenseExpired('2027-01-15', '2026-12-24'), false);
  assert.equal(isLicenseExpired('invalid-date', '2026-12-24'), false);
});

test('filterBusinessLicenses searches across name, email, WhatsApp, slug and filters by status', () => {
  const rows = [
    {
      id: 'barberia-el-patron',
      name: 'Barbería El Patrón',
      whatsappNumber: '+52 55 4890 1122',
      databaseNamespace: 'db_barberia_el_patron',
      ownerEmail: 'patron@barberia.mx',
      status: 'active',
    },
    {
      id: 'studio-nova',
      name: 'Studio Nova',
      whatsappNumber: '+52 33 9988 7766',
      databaseNamespace: 'db_studio_nova',
      ownerEmail: 'hola@studionova.mx',
      status: 'trial',
    },
  ];
  assert.equal(filterBusinessLicenses(rows, '', 'all').length, 2);
  assert.equal(filterBusinessLicenses(rows, '', 'trial').length, 1);
  assert.equal(filterBusinessLicenses(rows, '4890', 'all')[0].id, 'barberia-el-patron');
  assert.equal(filterBusinessLicenses(rows, 'studionova.mx', 'all')[0].id, 'studio-nova');
  assert.equal(filterBusinessLicenses(rows, 'studionova.mx', 'active').length, 0);
});

test('isValidImageSource allows safe URLs, relative assets, and raster data URIs while rejecting unsafe schemes', () => {
  assert.equal(isValidImageSource(''), true);
  assert.equal(isValidImageSource('/src/assets/images/hero_barbershop_1798127904931.jpg'), true);
  assert.equal(isValidImageSource('https://cdn.example.com/banner.webp'), true);
  assert.equal(isValidImageSource('data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=='), true);
  assert.equal(isValidImageSource('javascript:alert(1)'), false);
  assert.equal(isValidImageSource('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isValidImageSource('data:image/svg+xml;base64,PHN2Zz4='), false);
});

test('reorderListItem moves gallery or banner items cleanly within bounds', () => {
  assert.deepEqual(reorderListItem(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(reorderListItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(reorderListItem(['a', 'b'], -1, 1), ['a', 'b']);
});

test('getEffectiveSiteSections defaults all sections to true and honors owner toggles', () => {
  const defaults = getEffectiveSiteSections(undefined);
  assert.equal(defaults.showHero, true);
  assert.equal(defaults.showGallery, true);
  assert.equal(defaults.showBanners, true);

  const customized = getEffectiveSiteSections({ showGallery: false, showHours: false });
  assert.equal(customized.showGallery, false);
  assert.equal(customized.showHours, false);
  assert.equal(customized.showHero, true);
  assert.equal(customized.showServices, true);
});

test('resolveWhatsAppPresetTemplate returns custom template for recordatorio and preset copy otherwise', () => {
  const custom = 'Hola {{cliente}}, recuerda tu cita.';
  assert.equal(resolveWhatsAppPresetTemplate('recordatorio', custom), custom);
  assert.match(resolveWhatsAppPresetTemplate('aprobada', custom), /quedó aprobada/i);
  assert.match(resolveWhatsAppPresetTemplate('reagendar', custom), /cambiar de horario/i);
  assert.match(resolveWhatsAppPresetTemplate('gracias', custom), /Gracias por visitarnos/i);
});

test('getUpcomingWhatsAppQueue returns unsent approved appointments from today onward sorted by date and time', () => {
  const now = new Date(2026, 11, 24, 10, 0, 0);
  const yesterday = getOffsetIsoDate(-1, now);
  const today = getOffsetIsoDate(0, now);
  const tomorrow = getOffsetIsoDate(1, now);
  const plus2 = getOffsetIsoDate(2, now);

  const list = [
    { id: 'past', date: yesterday, time: '10:00', status: 'approved' as const, whatsappReminderSent: false },
    { id: 'later', date: plus2, time: '09:00', status: 'approved' as const, whatsappReminderSent: false },
    { id: 'tmrw-late', date: tomorrow, time: '16:00', status: 'approved' as const, whatsappReminderSent: false },
    { id: 'tmrw-early', date: tomorrow, time: '10:00', status: 'approved' as const, whatsappReminderSent: false },
    { id: 'today-ok', date: today, time: '18:00', status: 'approved' as const, whatsappReminderSent: false },
    { id: 'sent', date: tomorrow, time: '08:00', status: 'approved' as const, whatsappReminderSent: true },
    { id: 'pending', date: tomorrow, time: '09:00', status: 'pending' as const, whatsappReminderSent: false },
  ];

  assert.deepEqual(
    getUpcomingWhatsAppQueue(list, now).map((a) => a.id),
    ['today-ok', 'tmrw-early', 'tmrw-late', 'later'],
  );
});
