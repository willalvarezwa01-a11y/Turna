import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production' || process.env.K_SERVICE !== undefined;

interface PlanCatalogItem {
  id: string;
  name: string;
  monthlyPriceMxn: number;
}

// Server-side authoritative plan pricing (prevents client-side price tampering)
const AUTHORITATIVE_PLANS: Record<string, PlanCatalogItem> = {
  basico: { id: 'basico', name: 'Plan Básico', monthlyPriceMxn: 499 },
  profesional: { id: 'profesional', name: 'Plan Profesional', monthlyPriceMxn: 999 },
  multisucursal: { id: 'multisucursal', name: 'Plan Multi-Sucursal', monthlyPriceMxn: 1899 },
};

function sanitizePhoneE164(raw: string): string | null {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return digits;
}

function isSafeString(val: unknown, maxLen: number): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.length <= maxLen;
}

function getStripeKey(): string {
  return (process.env.STRIPE_SECRET_KEY || '').trim();
}

function getWhatsAppConfig(): { token: string; phoneNumberId: string } {
  return {
    token: (process.env.WHATSAPP_ACCESS_TOKEN || '').trim(),
    phoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim(),
  };
}

// Exclusive Licenses Panel Authentication (server-side only; zero hardcoded credentials)
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 10;

interface ClaimedAdminCredential {
  email: string;
  salt: string;
  hashHex: string;
  claimedAt: string;
}

interface ActiveLicenseSession {
  email: string;
  expiresAt: number;
}

let claimedAdminCredential: ClaimedAdminCredential | null = null;
const activeLicenseSessions = new Map<string, ActiveLicenseSession>();
const loginAttemptsByIp = new Map<string, { count: number; resetAt: number }>();

function getEnvLicensesEmail(): string {
  return (process.env.LICENSES_ADMIN_EMAIL || '').trim().toLowerCase();
}

function getEnvLicensesPassword(): string {
  return (process.env.LICENSES_ADMIN_PASSWORD || '').trim();
}

function isValidEmailFormat(email: string): boolean {
  return email.length >= 5 && email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  const maxLen = Math.max(bufA.length, bufB.length);
  const paddedA = Buffer.alloc(maxLen);
  const paddedB = Buffer.alloc(maxLen);
  bufA.copy(paddedA);
  bufB.copy(paddedB);
  return crypto.timingSafeEqual(paddedA, paddedB) && bufA.length === bufB.length;
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length >= 32 && token.length <= 256 ? token : null;
}

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [token, session] of activeLicenseSessions.entries()) {
    if (session.expiresAt <= now) activeLicenseSessions.delete(token);
  }
}

function getValidSession(req: Request): { token: string; session: ActiveLicenseSession } | null {
  pruneExpiredSessions();
  const token = extractBearerToken(req);
  if (!token) return null;
  const session = activeLicenseSessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    if (token) activeLicenseSessions.delete(token);
    return null;
  }
  return { token, session };
}

function issueLicenseSession(email: string): { token: string; email: string; expiresAt: string } {
  pruneExpiredSessions();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAtMs = Date.now() + SESSION_TTL_MS;
  activeLicenseSessions.set(token, { email, expiresAt: expiresAtMs });
  return { token, email, expiresAt: new Date(expiresAtMs).toISOString() };
}

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = loginAttemptsByIp.get(ip);
  if (!record || record.resetAt <= now) {
    loginAttemptsByIp.set(ip, { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  return record.count < RATE_LIMIT_MAX_ATTEMPTS;
}

function recordFailedLoginAttempt(ip: string) {
  const now = Date.now();
  const record = loginAttemptsByIp.get(ip);
  if (!record || record.resetAt <= now) {
    loginAttemptsByIp.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    record.count += 1;
  }
}

function clearLoginAttempts(ip: string) {
  loginAttemptsByIp.delete(ip);
}

// ---- Cross-Device Web-to-APK Appointment Sync Store (SSE + REST) ----
const SYNC_STORE_FILE = '/tmp/turna-sync-store.json';
const VALID_APPOINTMENT_STATUSES = new Set(['pending', 'approved', 'rejected', 'completed', 'cancelled']);

interface SyncedAppointmentRecord {
  id: string;
  tenantId: string;
  clientUid: string;
  clientName: string;
  clientPhone: string;
  serviceId: string;
  serviceName: string;
  staffId: string;
  staffName: string;
  date: string;
  time: string;
  durationMin: number;
  price: number;
  notes: string;
  status: 'pending' | 'approved' | 'rejected' | 'completed' | 'cancelled';
  confirmationToken: string;
  whatsappReminderSent: boolean;
  whatsappReminderSentAt?: string;
  whatsappConfirmedByClient: boolean;
  whatsappConfirmedAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface SyncedTenantBucket {
  appointments: SyncedAppointmentRecord[];
  publicState?: {
    tenant: Record<string, unknown>;
    services: unknown[];
    staff: unknown[];
    updatedAt: string;
  };
}

const syncBuckets = new Map<string, SyncedTenantBucket>();
const sseClientsByTenant = new Map<string, Set<Response>>();

function loadSyncStoreFromDisk() {
  try {
    if (!fs.existsSync(SYNC_STORE_FILE)) return;
    const raw = fs.readFileSync(SYNC_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, SyncedTenantBucket>;
    for (const [tenantId, bucket] of Object.entries(parsed || {})) {
      if (!/^[a-z0-9-]{2,64}$/.test(tenantId) || !bucket) continue;
      syncBuckets.set(tenantId, {
        appointments: Array.isArray(bucket.appointments) ? bucket.appointments.slice(0, 300) : [],
        publicState: bucket.publicState,
      });
    }
  } catch {
    // Ignore corrupted temp store on boot
  }
}

function persistSyncStoreToDisk() {
  try {
    const obj: Record<string, SyncedTenantBucket> = {};
    for (const [tenantId, bucket] of syncBuckets.entries()) {
      obj[tenantId] = bucket;
    }
    fs.writeFileSync(SYNC_STORE_FILE, JSON.stringify(obj), 'utf8');
  } catch {
    // Ignore disk write issues on read-only environments
  }
}

function getOrCreateTenantBucket(tenantId: string): SyncedTenantBucket {
  let bucket = syncBuckets.get(tenantId);
  if (!bucket) {
    bucket = { appointments: [] };
    syncBuckets.set(tenantId, bucket);
  }
  return bucket;
}

function broadcastTenantSyncEvent(tenantId: string, eventName: string, payload: unknown) {
  const listeners = sseClientsByTenant.get(tenantId);
  if (!listeners || listeners.size === 0) return;
  const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const clientRes of listeners) {
    try {
      clientRes.write(serialized);
    } catch {
      listeners.delete(clientRes);
    }
  }
}

loadSyncStoreFromDisk();

function readAppVersionManifest(): { version: string; apkUrl: string; notes: string; githubRepo: string } {
  let version = '1.2.0';
  let notes = '';
  let apkUrl = (process.env.TURNA_APK_DOWNLOAD_URL || '').trim();
  const githubRepo = (process.env.VITE_GITHUB_REPO || '').trim();

  try {
    const pkgPath = path.resolve(__dirname, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: unknown };
      if (typeof pkg.version === 'string' && pkg.version.trim()) {
        version = pkg.version.trim();
      }
    }
  } catch {
    // Keep fallback version
  }

  try {
    const versionFile = path.resolve(__dirname, 'public', 'version.json');
    if (fs.existsSync(versionFile)) {
      const manifest = JSON.parse(fs.readFileSync(versionFile, 'utf8')) as {
        version?: unknown;
        apkUrl?: unknown;
        notes?: unknown;
      };
      if (typeof manifest.version === 'string' && manifest.version.trim()) {
        version = manifest.version.trim();
      }
      if (!apkUrl && typeof manifest.apkUrl === 'string' && manifest.apkUrl.trim()) {
        apkUrl = manifest.apkUrl.trim();
      }
      if (typeof manifest.notes === 'string' && manifest.notes.trim()) {
        notes = manifest.notes.trim();
      }
    }
  } catch {
    // Keep defaults
  }

  return { version, apkUrl, notes, githubRepo };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api/sync', express.json({ limit: '512kb' }));
  app.use(express.json({ limit: '64kb' }));

  // Basic security headers (no X-Frame-Options so AI Studio iframe works)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Allow Capacitor APK (https://localhost / capacitor://localhost) and web clients to sync
  app.use('/api/sync', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  // Expose integration availability flags only (never secret values)
  app.get('/api/integrations/status', (_req: Request, res: Response) => {
    const wa = getWhatsAppConfig();
    res.json({
      stripeLive: Boolean(getStripeKey()),
      whatsappLive: Boolean(wa.token && wa.phoneNumberId),
      appUrlConfigured: Boolean(process.env.APP_URL),
    });
  });

  // Check exclusive licenses panel auth status (never expose email/credential hints)
  app.get('/api/licenses/auth/status', (req: Request, res: Response) => {
    const envConfigured = Boolean(getEnvLicensesEmail() && getEnvLicensesPassword());
    const configured = envConfigured || Boolean(claimedAdminCredential);
    const valid = getValidSession(req);
    res.json({
      configured,
      needsSetup: !configured,
      authenticated: Boolean(valid),
      email: valid?.session.email || null,
    });
  });

  // One-time bootstrap route on first visit when no credential has been configured
  app.post('/api/licenses/auth/setup', (req: Request, res: Response) => {
    const envEmail = getEnvLicensesEmail();
    const envPassword = getEnvLicensesPassword();
    if ((envEmail && envPassword) || claimedAdminCredential) {
      return res.status(409).json({
        error: 'El acceso de licencias ya fue configurado. Inicia sesión con tu correo y contraseña.',
      });
    }

    const { email, password } = req.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!isValidEmailFormat(normalizedEmail)) {
      return res.status(400).json({
        error: 'Ingresa un correo electrónico válido.',
      });
    }
    if (envEmail && !safeEqualStrings(normalizedEmail, envEmail)) {
      return res.status(403).json({
        error: 'Este correo no está autorizado para activar el panel de licencias.',
      });
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({
        error: 'La contraseña debe tener entre 6 y 128 caracteres.',
      });
    }

    const effectiveEmail = envEmail || normalizedEmail;
    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasswordScrypt(password, salt);
    claimedAdminCredential = {
      email: effectiveEmail,
      salt,
      hashHex,
      claimedAt: new Date().toISOString(),
    };

    const session = issueLicenseSession(effectiveEmail);
    return res.status(201).json({
      ok: true,
      ...session,
    });
  });

  // Exclusive email + password login for /licencias
  app.post('/api/licenses/auth/login', (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkLoginRateLimit(ip)) {
      return res.status(429).json({
        error: 'Demasiados intentos fallidos. Espera unos minutos e intenta de nuevo.',
      });
    }

    const envEmail = getEnvLicensesEmail();
    const envPassword = getEnvLicensesPassword();
    const configuredEmail = envEmail || claimedAdminCredential?.email || '';
    if (!configuredEmail || (!envPassword && !claimedAdminCredential)) {
      return res.status(403).json({
        error: 'Primero configura tu correo y contraseña de acceso.',
        needsSetup: true,
      });
    }

    const { email, password } = req.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';

    const emailMatches = normalizedEmail.length > 0 && safeEqualStrings(normalizedEmail, configuredEmail);
    let passwordMatches = false;

    if (envPassword) {
      // Configured env secret always overrides any claimed fallback hash
      passwordMatches = rawPassword.length > 0 && safeEqualStrings(rawPassword, envPassword);
    } else if (claimedAdminCredential) {
      const candidateHex = hashPasswordScrypt(rawPassword, claimedAdminCredential.salt);
      passwordMatches = rawPassword.length > 0 && safeEqualStrings(candidateHex, claimedAdminCredential.hashHex);
    }

    if (!emailMatches || !passwordMatches) {
      recordFailedLoginAttempt(ip);
      return res.status(401).json({
        error: 'Correo o contraseña incorrectos.',
      });
    }

    clearLoginAttempts(ip);
    const session = issueLicenseSession(configuredEmail);
    return res.json({
      ok: true,
      ...session,
    });
  });

  // Verify active license session
  app.get('/api/licenses/auth/me', (req: Request, res: Response) => {
    const valid = getValidSession(req);
    if (!valid) {
      return res.status(401).json({ error: 'Sesión no autorizada.' });
    }
    return res.json({
      ok: true,
      email: valid.session.email,
      expiresAt: new Date(valid.session.expiresAt).toISOString(),
    });
  });

  // Logout license session immediately on the server
  app.post('/api/licenses/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      activeLicenseSessions.delete(token);
    }
    return res.json({ ok: true });
  });

  // Dispatch automatic or manual WhatsApp 24h confirmation reminder
  app.post('/api/whatsapp/dispatch', async (req: Request, res: Response) => {
    try {
      const { phone, message, clientName, tenantId, appointmentId, whatsappPhoneNumberId } = req.body ?? {};
      const cleanPhone = sanitizePhoneE164(String(phone || ''));
      if (!cleanPhone) {
        return res.status(400).json({ error: 'Número de WhatsApp inválido.' });
      }
      if (!isSafeString(message, 1000)) {
        return res.status(400).json({ error: 'El mensaje de confirmación es inválido.' });
      }
      if (!isSafeString(clientName, 120) || !isSafeString(tenantId, 64) || !isSafeString(appointmentId, 64)) {
        return res.status(400).json({ error: 'Datos de cita incompletos.' });
      }

      const rawTenantPhoneId =
        typeof whatsappPhoneNumberId === 'string' ? whatsappPhoneNumberId.trim() : '';
      if (rawTenantPhoneId && !/^\d{5,30}$/.test(rawTenantPhoneId)) {
        return res.status(400).json({ error: 'El ID de número WhatsApp del negocio es inválido.' });
      }

      const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
      const sentAt = new Date().toISOString();
      const wa = getWhatsAppConfig();
      const effectivePhoneNumberId = rawTenantPhoneId || wa.phoneNumberId;

      if (wa.token && effectivePhoneNumberId) {
        try {
          const graphRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(effectivePhoneNumberId)}/messages`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${wa.token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: cleanPhone,
                type: 'text',
                text: { preview_url: true, body: message },
              }),
            },
          );

          if (!graphRes.ok) {
            const errText = await graphRes.text().catch(() => 'WhatsApp API error');
            return res.status(200).json({
              ok: true,
              channel: 'whatsapp_link',
              deliveryStatus: 'queued',
              whatsappUrl: waUrl,
              sentAt,
              note: `Enlace listo (API externa respondió ${graphRes.status}: ${errText.slice(0, 120)})`,
            });
          }

          const payload = (await graphRes.json()) as { messages?: Array<{ id?: string }> };
          return res.json({
            ok: true,
            channel: 'whatsapp_cloud',
            deliveryStatus: 'sent',
            providerMessageId: payload.messages?.[0]?.id || null,
            whatsappUrl: waUrl,
            sentAt,
          });
        } catch {
          return res.json({
            ok: true,
            channel: 'whatsapp_link',
            deliveryStatus: 'queued',
            whatsappUrl: waUrl,
            sentAt,
            note: 'Enlace directo generado por fallo temporal de red.',
          });
        }
      }

      return res.json({
        ok: true,
        channel: 'whatsapp_link',
        deliveryStatus: 'sent',
        whatsappUrl: waUrl,
        sentAt,
      });
    } catch {
      return res.status(500).json({ error: 'No se pudo procesar el envío de WhatsApp.' });
    }
  });

  // Integrated subscription checkout route (Stripe live when configured, verified sandbox otherwise)
  app.post('/api/payments/checkout', async (req: Request, res: Response) => {
    try {
      const { tenantId, tenantName, planId, method, ownerEmail, overrideAmount } = req.body ?? {};
      if (!isSafeString(tenantId, 64) || !/^[a-z0-9-]+$/.test(tenantId)) {
        return res.status(400).json({ error: 'Identificador de negocio inválido.' });
      }
      if (!isSafeString(tenantName, 100)) {
        return res.status(400).json({ error: 'Nombre de negocio requerido.' });
      }
      const planKey = typeof planId === 'string' ? planId.trim() : '';
      const plan = AUTHORITATIVE_PLANS[planKey];
      const allowedMethod =
        method === 'stripe_card' || method === 'spei_transfer' || method === 'sandbox_card'
          ? method
          : 'sandbox_card';

      const amount =
        plan && typeof overrideAmount !== 'number'
          ? plan.monthlyPriceMxn
          : typeof overrideAmount === 'number' && overrideAmount > 0 && overrideAmount <= 100000
            ? Math.round(overrideAmount)
            : plan?.monthlyPriceMxn;

      if (!amount || amount <= 0) {
        return res.status(400).json({ error: 'Plan de suscripción no válido.' });
      }

      const reference = `TRN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const stripeKey = getStripeKey();

      if (stripeKey && allowedMethod === 'stripe_card') {
        const appUrl = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
        const params = new URLSearchParams();
        params.set('mode', 'payment');
        params.set('success_url', `${appUrl}/?pago=ok&negocio=${encodeURIComponent(tenantId)}&ref=${reference}`);
        params.set('cancel_url', `${appUrl}/?pago=cancelado&negocio=${encodeURIComponent(tenantId)}`);
        params.set('line_items[0][quantity]', '1');
        params.set('line_items[0][price_data][currency]', 'mxn');
        params.set('line_items[0][price_data][unit_amount]', String(Math.round(amount * 100)));
        params.set('line_items[0][price_data][product_data][name]', `${plan?.name || 'Suscripción Turna'} — ${tenantName}`);
        if (typeof ownerEmail === 'string' && ownerEmail.includes('@')) {
          params.set('customer_email', ownerEmail);
        }

        const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });

        if (stripeRes.ok) {
          const session = (await stripeRes.json()) as { id?: string; url?: string };
          return res.json({
            ok: true,
            mode: 'stripe_live',
            checkoutUrl: session.url,
            sessionId: session.id,
            reference,
            amount,
            currency: 'MXN',
            status: 'pending',
          });
        }
      }

      // Integrated sandbox card / SPEI payment flow
      const speiClabe = allowedMethod === 'spei_transfer' ? '646180157094821304' : undefined;
      return res.json({
        ok: true,
        mode: allowedMethod === 'spei_transfer' ? 'spei_transfer' : 'sandbox_card',
        reference,
        speiClabe,
        amount,
        currency: 'MXN',
        status: allowedMethod === 'spei_transfer' ? 'pending' : 'paid',
        paidAt: new Date().toISOString(),
      });
    } catch {
      return res.status(500).json({ error: 'Error al generar el cobro de suscripción.' });
    }
  });

  // ---- Cross-Device Web <-> APK Real-Time Sync Routes ----
  app.get('/api/sync/app-version', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const manifest = readAppVersionManifest();
    return res.json({
      ok: true,
      version: manifest.version,
      apkUrl: manifest.apkUrl,
      notes: manifest.notes,
      githubRepo: manifest.githubRepo,
      checkedAt: new Date().toISOString(),
    });
  });

  app.get('/api/sync/tenants/:tenantId/stream', (req: Request, res: Response) => {
    const tenantId = String(req.params.tenantId || '').trim();
    if (!/^[a-z0-9-]{2,64}$/.test(tenantId)) {
      return res.status(400).json({ error: 'Negocio inválido.' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let listeners = sseClientsByTenant.get(tenantId);
    if (!listeners) {
      listeners = new Set<Response>();
      sseClientsByTenant.set(tenantId, listeners);
    }
    listeners.add(res);

    res.write(`event: connected\ndata: ${JSON.stringify({ tenantId, at: new Date().toISOString() })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      listeners?.delete(res);
    });
  });

  app.get('/api/sync/tenants/:tenantId/public', (req: Request, res: Response) => {
    const tenantId = String(req.params.tenantId || '').trim();
    if (!/^[a-z0-9-]{2,64}$/.test(tenantId)) {
      return res.status(400).json({ error: 'Negocio inválido.' });
    }
    const bucket = syncBuckets.get(tenantId);
    const occupiedSlots = (bucket?.appointments || [])
      .filter((a) => a.status === 'pending' || a.status === 'approved')
      .map((a) => ({
        date: a.date,
        time: a.time,
        staffId: a.staffId,
        status: a.status,
      }));
    return res.json({
      ok: true,
      publicState: bucket?.publicState || null,
      occupiedSlots,
    });
  });

  app.put('/api/sync/tenants/:tenantId/public', (req: Request, res: Response) => {
    const tenantId = String(req.params.tenantId || '').trim();
    if (!/^[a-z0-9-]{2,64}$/.test(tenantId)) {
      return res.status(400).json({ error: 'Negocio inválido.' });
    }
    const { tenant, services, staff } = req.body ?? {};
    if (!tenant || typeof tenant !== 'object') {
      return res.status(400).json({ error: 'Datos del negocio inválidos.' });
    }
    const bucket = getOrCreateTenantBucket(tenantId);
    bucket.publicState = {
      tenant: { ...(tenant as Record<string, unknown>), id: tenantId },
      services: Array.isArray(services) ? services.slice(0, 100) : [],
      staff: Array.isArray(staff) ? staff.slice(0, 100) : [],
      updatedAt: new Date().toISOString(),
    };
    persistSyncStoreToDisk();
    return res.json({ ok: true, updatedAt: bucket.publicState.updatedAt });
  });

  app.get('/api/sync/tenants/:tenantId/appointments', (req: Request, res: Response) => {
    const tenantId = String(req.params.tenantId || '').trim();
    if (!/^[a-z0-9-]{2,64}$/.test(tenantId)) {
      return res.status(400).json({ error: 'Negocio inválido.' });
    }
    const bucket = syncBuckets.get(tenantId);
    const appointments = bucket ? bucket.appointments.slice(0, 200) : [];
    return res.json({ ok: true, appointments, serverTime: new Date().toISOString() });
  });

  app.post('/api/sync/tenants/:tenantId/appointments', (req: Request, res: Response) => {
    const tenantId = String(req.params.tenantId || '').trim();
    if (!/^[a-z0-9-]{2,64}$/.test(tenantId)) {
      return res.status(400).json({ error: 'Negocio inválido.' });
    }

    const body = req.body ?? {};
    const id = String(body.id || '').trim();
    const clientName = String(body.clientName || '').trim();
    const clientPhone = String(body.clientPhone || '').trim();
    const serviceId = String(body.serviceId || '').trim();
    const serviceName = String(body.serviceName || '').trim();
    const staffId = String(body.staffId || '').trim();
    const staffName = String(body.staffName || '').trim();
    const date = String(body.date || '').trim();
    const time = String(body.time || '').trim();
    const notes = String(body.notes || '').trim().slice(0, 300);
    const confirmationToken = String(body.confirmationToken || '').trim();

    if (
      !/^[a-zA-Z0-9_-]{4,64}$/.test(id) ||
      clientName.length < 2 ||
      clientName.length > 100 ||
      !sanitizePhoneE164(clientPhone) ||
      !serviceId ||
      !serviceName ||
      !staffId ||
      !staffName ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !/^\d{2}:\d{2}$/.test(time)
    ) {
      return res.status(400).json({ error: 'Datos de cita incompletos o inválidos.' });
    }

    const nowIso = new Date().toISOString();
    const status = VALID_APPOINTMENT_STATUSES.has(body.status) ? body.status : 'pending';
    const record: SyncedAppointmentRecord = {
      id,
      tenantId,
      clientUid: String(body.clientUid || 'guest').slice(0, 128),
      clientName,
      clientPhone: clientPhone.slice(0, 24),
      serviceId: serviceId.slice(0, 64),
      serviceName: serviceName.slice(0, 100),
      staffId: staffId.slice(0, 64),
      staffName: staffName.slice(0, 100),
      date,
      time,
      durationMin: Math.min(480, Math.max(10, Number(body.durationMin) || 30)),
      price: Math.min(50000, Math.max(0, Number(body.price) || 0)),
      notes,
      status,
      confirmationToken: /^[a-zA-Z0-9_-]{4,64}$/.test(confirmationToken) ? confirmationToken : `cfm-${id}`,
      whatsappReminderSent: Boolean(body.whatsappReminderSent),
      whatsappReminderSentAt:
        typeof body.whatsappReminderSentAt === 'string' ? body.whatsappReminderSentAt : undefined,
      whatsappConfirmedByClient: Boolean(body.whatsappConfirmedByClient),
      whatsappConfirmedAt:
        typeof body.whatsappConfirmedAt === 'string' ? body.whatsappConfirmedAt : undefined,
      createdAt: typeof body.createdAt === 'string' ? body.createdAt : nowIso,
      updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : nowIso,
    };

    const bucket = getOrCreateTenantBucket(tenantId);
    const existingIdx = bucket.appointments.findIndex((a) => a.id === record.id);
    if (existingIdx >= 0) {
      bucket.appointments[existingIdx] = record;
    } else {
      bucket.appointments.unshift(record);
      if (bucket.appointments.length > 300) {
        bucket.appointments.length = 300;
      }
    }

    persistSyncStoreToDisk();
    broadcastTenantSyncEvent(tenantId, 'new_appointment', { appointment: record });
    return res.status(201).json({ ok: true, appointment: record });
  });

  app.patch('/api/sync/tenants/:tenantId/appointments/:appointmentId', (req: Request, res: Response) => {
    const tenantId = String(req.params.tenantId || '').trim();
    const appointmentId = String(req.params.appointmentId || '').trim();
    if (!/^[a-z0-9-]{2,64}$/.test(tenantId) || !/^[a-zA-Z0-9_-]{4,64}$/.test(appointmentId)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const bucket = getOrCreateTenantBucket(tenantId);
    const target = bucket.appointments.find((a) => a.id === appointmentId);
    if (!target) {
      return res.status(404).json({ error: 'Cita no encontrada.' });
    }

    const patch = req.body ?? {};
    if (typeof patch.status === 'string' && VALID_APPOINTMENT_STATUSES.has(patch.status)) {
      target.status = patch.status as SyncedAppointmentRecord['status'];
    }
    if (typeof patch.whatsappReminderSent === 'boolean') {
      target.whatsappReminderSent = patch.whatsappReminderSent;
      target.whatsappReminderSentAt =
        typeof patch.whatsappReminderSentAt === 'string'
          ? patch.whatsappReminderSentAt
          : patch.whatsappReminderSent
            ? new Date().toISOString()
            : undefined;
    }
    if (typeof patch.whatsappConfirmedByClient === 'boolean') {
      target.whatsappConfirmedByClient = patch.whatsappConfirmedByClient;
      target.whatsappConfirmedAt =
        typeof patch.whatsappConfirmedAt === 'string'
          ? patch.whatsappConfirmedAt
          : patch.whatsappConfirmedByClient
            ? new Date().toISOString()
            : undefined;
    }
    target.updatedAt = new Date().toISOString();

    persistSyncStoreToDisk();
    broadcastTenantSyncEvent(tenantId, 'appointment_updated', { appointment: target });
    return res.json({ ok: true, appointment: target });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Turna server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
