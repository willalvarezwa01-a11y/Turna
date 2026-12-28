import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppProvider, useApp } from './lib/store';
import type { AppViewMode } from './types';
import { CANVAS_TONES, computeAccentHover, computeAccentSoft, parseAppRoute } from './utils/bookingLogic';
import { PortalHubView } from './components/PortalHubView';
import { PublicBookingView } from './components/PublicBookingView';
import { BusinessAdminView } from './components/BusinessAdminView';
import { SuperAdminView } from './components/SuperAdminView';
import { ClientConfirmView } from './components/ClientConfirmView';
import { PromoKitView } from './components/PromoKitView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastStack } from './components/Toast';
import { OfflineIndicator } from './components/OfflineIndicator';
import { getDirectAdminTenantId } from './lib/cloudSync';
import { isNativeApp } from './lib/notifications';

function WorkspaceShell() {
  const {
    data,
    activeTenant,
    setActiveTenantId,
    setAdminReceiverActive,
    syncPublicTenantFromCloud,
  } = useApp();
  const knownIds = useMemo(() => data.tenants.map((t) => t.id), [data.tenants]);

  const initialRoute = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parseAppRoute(window.location.pathname, window.location.search, knownIds)
        : { view: 'hub' as const },
    // Intentionally evaluated once on mount for initial deep link
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [mode, setMode] = useState<AppViewMode>(initialRoute.view);
  const [confirmToken, setConfirmToken] = useState<string>(
    initialRoute.view === 'confirm' ? initialRoute.token : '',
  );

  // Sync active tenant from initial URL path or query param (or direct APK business setting)
  useEffect(() => {
    if (
      (initialRoute.view === 'client' || initialRoute.view === 'business_admin') &&
      initialRoute.tenantId
    ) {
      setActiveTenantId(initialRoute.tenantId);
    } else if (initialRoute.view === 'confirm' && initialRoute.tenantId) {
      setActiveTenantId(initialRoute.tenantId);
    } else if (initialRoute.view === 'hub' && isNativeApp()) {
      const savedDirectTenant = getDirectAdminTenantId();
      if (savedDirectTenant && knownIds.includes(savedDirectTenant)) {
        setActiveTenantId(savedDirectTenant);
        setMode('business_admin');
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', `/${encodeURIComponent(savedDirectTenant)}/admin`);
        }
      }
    }
  }, [initialRoute, knownIds, setActiveTenantId]);

  // Activate real-time incoming booking notifications when in Business Admin or native APK
  useEffect(() => {
    setAdminReceiverActive(mode === 'business_admin' || isNativeApp());
  }, [mode, setAdminReceiverActive]);

  // Keep public booking view synced with latest services, staff, branding, and occupied time slots
  useEffect(() => {
    if (mode === 'client' && activeTenant.id) {
      void syncPublicTenantFromCloud(activeTenant.id);
    }
  }, [activeTenant.id, mode, syncPublicTenantFromCloud]);

  // Listen to browser Back / Forward navigation
  useEffect(() => {
    const onPopState = () => {
      const parsed = parseAppRoute(window.location.pathname, window.location.search, knownIds);
      setMode(parsed.view);
      if (parsed.view === 'client' || parsed.view === 'business_admin') {
        setActiveTenantId(parsed.tenantId);
      } else if (parsed.view === 'confirm') {
        setConfirmToken(parsed.token);
        if (parsed.tenantId) setActiveTenantId(parsed.tenantId);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [knownIds, setActiveTenantId]);

  // Apply dynamic per-tenant branding theme variables cleanly to document root
  useEffect(() => {
    const root = document.documentElement;
    if (mode === 'hub' || mode === 'super_admin' || mode === 'promo') {
      root.style.setProperty('--tenant-accent', '#181a1d');
      root.style.setProperty('--tenant-accent-hover', '#2c3036');
      root.style.setProperty('--tenant-accent-soft', '#eeeeea');
      root.style.setProperty('--tenant-canvas', '#f6f6f3');
      root.style.setProperty('--tenant-border', '#e3e3de');
      return;
    }
    const tone = CANVAS_TONES[activeTenant.canvasTone] || CANVAS_TONES.alabaster;
    root.style.setProperty('--tenant-accent', activeTenant.accentColor);
    root.style.setProperty('--tenant-accent-hover', computeAccentHover(activeTenant.accentColor));
    root.style.setProperty('--tenant-accent-soft', computeAccentSoft(activeTenant.accentColor));
    root.style.setProperty('--tenant-canvas', tone.bg);
    root.style.setProperty('--tenant-border', tone.border);
  }, [mode, activeTenant.accentColor, activeTenant.canvasTone]);

  const navigatePath = useCallback(
    (nextPath: string, nextMode: AppViewMode, tenantId?: string) => {
      if (tenantId) setActiveTenantId(tenantId);
      if (typeof window !== 'undefined' && window.location.pathname + window.location.search !== nextPath) {
        window.history.pushState({}, '', nextPath);
      }
      setMode(nextMode);
      window.scrollTo({ top: 0 });
    },
    [setActiveTenantId],
  );

  const handleNavigate = useCallback(
    (next: AppViewMode, tenantIdOverride?: string) => {
      const targetTenantId = tenantIdOverride || activeTenant.id;
      if (next === 'hub') {
        navigatePath('/', 'hub');
      } else if (next === 'promo') {
        navigatePath('/promo', 'promo');
      } else if (next === 'super_admin') {
        navigatePath('/licencias', 'super_admin');
      } else if (next === 'business_admin') {
        navigatePath(`/${encodeURIComponent(targetTenantId)}/admin`, 'business_admin', targetTenantId);
      } else if (next === 'client') {
        navigatePath(`/${encodeURIComponent(targetTenantId)}`, 'client', targetTenantId);
      }
    },
    [activeTenant.id, navigatePath],
  );

  const handleOpenConfirmToken = useCallback(
    (token: string) => {
      setConfirmToken(token);
      navigatePath(`/confirmar/${encodeURIComponent(token)}`, 'confirm');
    },
    [navigatePath],
  );

  const hasActiveTenant = data.tenants.some((t) => t.id === activeTenant.id);

  return (
    <>
      {mode === 'hub' && (
        <PortalHubView
          onOpenBooking={(tenantId) => handleNavigate('client', tenantId)}
          onOpenBusinessAdmin={(tenantId) => handleNavigate('business_admin', tenantId)}
          onOpenLicenses={() => handleNavigate('super_admin')}
          onOpenPromo={() => handleNavigate('promo')}
        />
      )}
      {(mode === 'client' || mode === 'business_admin') && !hasActiveTenant && (
        <div className="flex min-h-screen items-center justify-center bg-[#f6f6f3] p-6">
          <div className="card-flat w-full max-w-md p-8 text-center">
            <h1 className="font-display text-xl font-bold text-[#141619]">Portal no disponible</h1>
            <p className="mt-2 text-sm text-[#5c6066]">
              Este negocio fue eliminado o aún no tiene un portal activo asignado.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => handleNavigate('hub')}
                className="rounded-lg border border-[#e3e3de] bg-white px-4 py-2 text-sm font-medium text-[#141619] cursor-pointer"
              >
                Ir al inicio
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('super_admin')}
                className="rounded-lg bg-[#181a1d] px-4 py-2 text-sm font-medium text-white cursor-pointer"
              >
                Ir a licencias
              </button>
            </div>
          </div>
        </div>
      )}
      {mode === 'client' && hasActiveTenant && (
        <PublicBookingView
          onNavigate={handleNavigate}
          onOpenConfirmToken={handleOpenConfirmToken}
        />
      )}
      {mode === 'business_admin' && hasActiveTenant && (
        <BusinessAdminView
          onNavigate={handleNavigate}
          onOpenConfirmToken={handleOpenConfirmToken}
        />
      )}
      {mode === 'super_admin' && (
        <SuperAdminView
          onNavigate={(nextMode, tenantId) => handleNavigate(nextMode, tenantId)}
        />
      )}
      {mode === 'promo' && (
        <PromoKitView onBackToHub={() => handleNavigate('hub')} />
      )}
      {mode === 'confirm' && (
        <ClientConfirmView
          token={confirmToken}
          onBack={() => handleNavigate('client')}
        />
      )}
      <OfflineIndicator />
      <ToastStack />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <WorkspaceShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
