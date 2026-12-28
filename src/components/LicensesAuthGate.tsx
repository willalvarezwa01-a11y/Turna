import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { validateLicensesSetupForm } from '../utils/bookingLogic';

interface AuthStatusResponse {
  configured: boolean;
  needsSetup: boolean;
  authenticated: boolean;
  email: string | null;
}

interface Props {
  onBackToHub: () => void;
  children: (session: { email: string; token: string; onLogout: () => Promise<void> }) => ReactNode;
}

export function LicensesAuthGate({ onBackToHub, children }: Props) {
  // Keep bearer token strictly in React memory (never persisted in localStorage/sessionStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/licenses/auth/status', {
          headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : undefined,
        });
        if (!res.ok) {
          throw new Error('No se pudo verificar el estado de acceso.');
        }
        const json = (await res.json()) as AuthStatusResponse;
        if (cancelled) return;
        setNeedsSetup(Boolean(json.needsSetup));
        if (json.authenticated && json.email && sessionToken) {
          setSessionEmail(json.email);
        } else if (!json.authenticated) {
          setSessionToken(null);
          setSessionEmail(null);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg('No se pudo conectar con el servidor de autenticación.');
        }
      } finally {
        if (!cancelled) setStatusLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const validationError = validateLicensesSetupForm({
      email,
      password,
      confirmPassword,
    });
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/licenses/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; token?: string; email?: string; error?: string };
      if (!res.ok || !json.ok || !json.token || !json.email) {
        setErrorMsg(json.error || 'No se pudo guardar el acceso.');
        return;
      }
      setNeedsSetup(false);
      setSessionToken(json.token);
      setSessionEmail(json.email);
      setPassword('');
      setConfirmPassword('');
    } catch {
      setErrorMsg('Error de conexión al guardar la configuración.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Ingresa tu correo electrónico y contraseña.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/licenses/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        token?: string;
        email?: string;
        error?: string;
        needsSetup?: boolean;
      };
      if (json.needsSetup) {
        setNeedsSetup(true);
        setErrorMsg('Primero registra tu correo y genera tu contraseña de acceso.');
        return;
      }
      if (!res.ok || !json.ok || !json.token || !json.email) {
        setErrorMsg(json.error || 'Correo o contraseña incorrectos.');
        return;
      }
      setSessionToken(json.token);
      setSessionEmail(json.email);
      setPassword('');
    } catch {
      setErrorMsg('No se pudo validar tu acceso. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    const activeToken = sessionToken;
    setSessionToken(null);
    setSessionEmail(null);
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setErrorMsg(null);
    if (activeToken) {
      await fetch('/api/licenses/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeToken}` },
      }).catch(() => {
        // Ignore network error during logout cleanup
      });
    }
  };

  if (sessionToken && sessionEmail) {
    return <>{children({ email: sessionEmail, token: sessionToken, onLogout: handleLogout })}</>;
  }

  return (
    <div className="min-h-screen bg-[#f6f6f3] flex flex-col">
      <header className="border-b border-[#e3e3de] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2 font-display text-base font-bold text-[#141619]">
            <ShieldCheck className="h-4 w-4 text-[#141619]" />
            <span>Turna Licencias</span>
          </div>
          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3e3de] bg-white px-3 py-1.5 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al inicio
          </button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <section className="card-flat w-full max-w-md p-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#181a1d] text-white">
            <Lock className="h-5 w-5" />
          </div>

          <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-[#141619]">
            {needsSetup ? 'Configura tu acceso de licencias' : 'Acceso a licencias'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5c6066]">
            {needsSetup
              ? 'Por ser tu primer ingreso, registra tu correo y genera una contraseña privada para crear y administrar licencias.'
              : 'Ingresa el correo y la contraseña que configuraste para administrar licencias y suscripciones.'}
          </p>

          {statusLoading ? (
            <p className="mt-8 text-sm text-[#5c6066]">Verificando acceso seguro…</p>
          ) : (
            <form
              onSubmit={needsSetup ? handleSetupSubmit : handleLoginSubmit}
              className="mt-6 space-y-4"
              noValidate
            >
              <div>
                <label htmlFor="lic-email" className="block text-xs font-medium text-[#141619]">
                  Correo electrónico
                </label>
                <input
                  id="lic-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  className="mt-1.5 w-full rounded-lg border border-[#e3e3de] bg-white px-3.5 py-2.5 text-sm text-[#141619] focus:border-[#181a1d] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="lic-password" className="block text-xs font-medium text-[#141619]">
                  {needsSetup ? 'Generar contraseña' : 'Contraseña'}
                </label>
                <input
                  id="lic-password"
                  name="password"
                  type="password"
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="mt-1.5 w-full rounded-lg border border-[#e3e3de] bg-white px-3.5 py-2.5 text-sm text-[#141619] focus:border-[#181a1d] focus:outline-none"
                />
              </div>

              {needsSetup && (
                <div>
                  <label htmlFor="lic-confirm" className="block text-xs font-medium text-[#141619]">
                    Confirmar contraseña
                  </label>
                  <input
                    id="lic-confirm"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repite tu contraseña"
                    className="mt-1.5 w-full rounded-lg border border-[#e3e3de] bg-white px-3.5 py-2.5 text-sm text-[#141619] focus:border-[#181a1d] focus:outline-none"
                  />
                </div>
              )}

              {errorMsg && (
                <p
                  role="alert"
                  className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#991b1b]"
                >
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#181a1d] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2c3036] disabled:opacity-60 cursor-pointer"
              >
                {submitting
                  ? 'Validando…'
                  : needsSetup
                    ? 'Guardar acceso y entrar'
                    : 'Entrar al panel de licencias'}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
