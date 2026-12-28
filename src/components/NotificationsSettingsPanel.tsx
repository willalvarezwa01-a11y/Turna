import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  RefreshCw,
  Send,
  Smartphone,
  Volume2,
  Wifi,
} from 'lucide-react';
import { useApp } from '../lib/store';
import {
  getNotificationPermissionState,
  isNativeApp,
  requestAppNotificationPermission,
  syncAndroidUpcomingReminders,
  type AppNotificationPermission,
} from '../lib/notifications';
import { getDirectAdminTenantId, setDirectAdminTenantId } from '../lib/cloudSync';
import {
  buildFutureReminderSchedule,
  formatAlertTimeLabel,
  LEAD_MINUTES_OPTIONS,
  type NotificationLeadMinutes,
} from '../utils/notificationLogic';
import { formatHumanDate } from '../utils/bookingLogic';

export const NotificationsSettingsPanel: React.FC = () => {
  const {
    data,
    activeTenant,
    getNotificationSettings,
    updateNotificationSettings,
    sendTestNotification,
    liveSyncConnected,
    lastSyncAt,
    syncServerUrl,
    updateSyncServerUrl,
    syncAppointmentsNow,
    notify,
  } = useApp();

  const settings = getNotificationSettings(activeTenant.id);
  const appointments = data.databases[activeTenant.id]?.appointments || [];
  const [permission, setPermission] = useState<AppNotificationPermission>('default');
  const [requesting, setRequesting] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [urlDraft, setUrlDraft] = useState(syncServerUrl);
  const [directOpenEnabled, setDirectOpenEnabled] = useState<boolean>(
    () => getDirectAdminTenantId() === activeTenant.id,
  );

  useEffect(() => {
    void getNotificationPermissionState().then(setPermission);
  }, []);

  useEffect(() => {
    setUrlDraft(syncServerUrl);
  }, [syncServerUrl]);

  useEffect(() => {
    setDirectOpenEnabled(getDirectAdminTenantId() === activeTenant.id);
  }, [activeTenant.id]);

  const upcomingAlerts = useMemo(
    () => buildFutureReminderSchedule(activeTenant.name, appointments, settings, new Date(), 8),
    [activeTenant.name, appointments, settings],
  );

  const handleRequestPermission = async () => {
    setRequesting(true);
    try {
      const next = await requestAppNotificationPermission();
      setPermission(next);
      if (next === 'granted') {
        notify('Notificaciones activadas en este dispositivo.');
        if (isNativeApp()) {
          await syncAndroidUpcomingReminders(activeTenant.id, activeTenant.name, appointments, settings);
        }
      } else if (next === 'denied') {
        notify('El dispositivo bloqueó las notificaciones. Actívalas en ajustes del navegador o app.', 'error');
      }
    } finally {
      setRequesting(false);
    }
  };

  const handleLeadChange = (leadMinutes: NotificationLeadMinutes) => {
    updateNotificationSettings(activeTenant.id, { leadMinutes });
    notify(
      `Aviso configurado ${
        leadMinutes === 60 ? '1 hora' : leadMinutes === 120 ? '2 horas' : `${leadMinutes} min`
      } antes de cada cita.`,
    );
  };

  const handleManualSync = async () => {
    setSyncingNow(true);
    try {
      await syncAppointmentsNow(activeTenant.id);
      notify('Citas sincronizadas con la web.', 'info');
    } finally {
      setSyncingNow(false);
    }
  };

  const handleSaveServerUrl = (e: React.FormEvent) => {
    e.preventDefault();
    updateSyncServerUrl(urlDraft);
    void syncAppointmentsNow(activeTenant.id);
  };

  const handleToggleDirectOpen = (checked: boolean) => {
    setDirectAdminTenantId(checked ? activeTenant.id : null);
    setDirectOpenEnabled(checked);
    notify(
      checked
        ? `Al abrir la app móvil entrarás directo al panel de ${activeTenant.name}.`
        : 'La app abrirá en la pantalla principal.',
      'info',
    );
  };

  const lastSyncLabel = useMemo(() => {
    if (!lastSyncAt) return 'Esperando sincronización';
    try {
      return new Date(lastSyncAt).toLocaleTimeString('es-MX', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return 'Sincronizado';
    }
  }, [lastSyncAt]);

  return (
    <div className="space-y-6">
      {/* Live Web -> APK Connection Card */}
      <section className="card-flat p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-lg font-bold text-[#141619]">
                Conexión en vivo (Web → APK)
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  liveSyncConnected
                    ? 'bg-[#dcfce7] text-[#15803d]'
                    : 'bg-[#fef3c7] text-[#92400e]'
                }`}
              >
                <Wifi className="h-3 w-3" />
                <span>{liveSyncConnected ? 'Conectado en tiempo real' : 'Sincronización activa'}</span>
              </span>
            </div>
            <p className="mt-1 text-sm text-[#5c6066]">
              Cuando un cliente aparta una cita desde tu enlace web, esta app la recibe al instante y lanza la notificación real en tu teléfono.
            </p>
          </div>
          <button
            type="button"
            disabled={syncingNow}
            onClick={() => void handleManualSync()}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--tenant-border)] bg-white px-4 py-2 text-xs font-medium text-[#141619] hover:border-[#181a1d] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
            <span>{syncingNow ? 'Actualizando...' : 'Actualizar citas'}</span>
          </button>
        </div>

        <form onSubmit={handleSaveServerUrl} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex-1 text-xs font-medium text-[#5c6066]">
            Dirección web donde apartan tus clientes
            <input
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://tu-sitio-turna.run.app"
              className="mt-1.5 w-full rounded-lg border border-[var(--tenant-border)] bg-white px-3 py-2 text-xs text-[#141619]"
            />
          </label>
          <button
            type="submit"
            className="rounded-lg bg-[#181a1d] px-4 py-2 text-xs font-medium text-white hover:bg-[#2c3036] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Guardar conexión
          </button>
        </form>

        <div className="mt-4 flex flex-col gap-3 border-t border-[var(--tenant-border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2.5 text-xs text-[#141619] cursor-pointer">
            <input
              type="checkbox"
              checked={directOpenEnabled}
              onChange={(e) => handleToggleDirectOpen(e.target.checked)}
              className="h-4 w-4 accent-[#181a1d] cursor-pointer"
            />
            <Smartphone className="h-3.5 w-3.5 text-[#5c6066]" />
            <span>Abrir directo el panel de {activeTenant.name} al iniciar el APK</span>
          </label>
          <span className="font-mono-num text-[11px] text-[#5c6066]">
            Última revisión: {lastSyncLabel}
          </span>
        </div>
      </section>

      <section className="card-flat p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[#141619]">
              Alertas de citas en este dispositivo
            </h2>
            <p className="mt-1 text-sm text-[#5c6066]">
              Recibe un aviso cada vez que se agende una nueva cita y cuando la cita de un cliente esté por comenzar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void sendTestNotification(activeTenant.id)}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--tenant-border)] bg-white px-4 py-2 text-xs font-medium text-[#141619] hover:border-[#181a1d] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Enviar prueba</span>
          </button>
        </div>

        {/* Permission status row */}
        <div
          className={`mt-5 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
            permission === 'granted'
              ? 'border-[#16a34a]/30 bg-[#f0fdf4]'
              : permission === 'denied'
                ? 'border-[#dc2626]/30 bg-[#fef2f2]'
                : 'border-[#d97706]/30 bg-[#fffbeb]'
          }`}
        >
          <div className="flex items-start gap-3">
            {permission === 'granted' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16a34a]" />
            ) : permission === 'denied' ? (
              <BellOff className="mt-0.5 h-5 w-5 shrink-0 text-[#dc2626]" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#d97706]" />
            )}
            <div className="text-sm">
              <p className="font-semibold text-[#141619]">
                {permission === 'granted'
                  ? 'Permiso de notificaciones activo'
                  : permission === 'denied'
                    ? 'Notificaciones bloqueadas en este dispositivo'
                    : permission === 'unsupported'
                      ? 'Solo avisos dentro de la app disponibles en este navegador'
                      : 'Activa las notificaciones para recibir alertas fuera de la pantalla'}
              </p>
              <p className="mt-0.5 text-xs text-[#5c6066]">
                {isNativeApp()
                  ? 'En tu celular Android recibirás alertas reales en la barra de notificaciones para cada nueva cita y recordatorio previo.'
                  : permission === 'granted'
                    ? 'Verás avisos del navegador y sonido mientras Turna esté abierta o instalada.'
                    : 'Mientras tanto también recibirás avisos visibles dentro del panel.'}
              </p>
            </div>
          </div>

          {permission !== 'granted' && permission !== 'unsupported' && (
            <button
              type="button"
              disabled={requesting}
              onClick={() => void handleRequestPermission()}
              className="tenant-btn-primary inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>{requesting ? 'Solicitando...' : 'Activar notificaciones'}</span>
            </button>
          )}
        </div>

        {/* Toggles */}
        <div className="mt-6 divide-y divide-[var(--tenant-border)] border-t border-[var(--tenant-border)]">
          <label className="flex items-center justify-between gap-4 py-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-[#141619]">Activar alertas para este negocio</p>
              <p className="text-xs text-[#5c6066]">Interruptor general de notificaciones de {activeTenant.name}.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(e) => updateNotificationSettings(activeTenant.id, { enabled: e.target.checked })}
              className="h-4 w-4 accent-[#181a1d] cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-4 py-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-[#141619]">Cada vez que se agende una cita</p>
              <p className="text-xs text-[#5c6066]">Avisa al instante con nombre del cliente, servicio, especialista y horario.</p>
            </div>
            <input
              type="checkbox"
              disabled={!settings.enabled}
              checked={settings.notifyOnNewBooking}
              onChange={(e) =>
                updateNotificationSettings(activeTenant.id, { notifyOnNewBooking: e.target.checked })
              }
              className="h-4 w-4 accent-[#181a1d] cursor-pointer disabled:opacity-40"
            />
          </label>

          <label className="flex items-center justify-between gap-4 py-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-[#141619]">Antes de que llegue la cita del cliente</p>
              <p className="text-xs text-[#5c6066]">Envía un recordatorio previo para preparar el servicio o confirmar por WhatsApp.</p>
            </div>
            <input
              type="checkbox"
              disabled={!settings.enabled}
              checked={settings.notifyUpcoming}
              onChange={(e) =>
                updateNotificationSettings(activeTenant.id, { notifyUpcoming: e.target.checked })
              }
              className="h-4 w-4 accent-[#181a1d] cursor-pointer disabled:opacity-40"
            />
          </label>

          <div className="py-4">
            <div className="flex items-center gap-2 text-sm font-medium text-[#141619]">
              <Clock className="h-4 w-4 text-[#5c6066]" />
              <span>¿Cuánto tiempo antes avisarte?</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {LEAD_MINUTES_OPTIONS.map((opt) => {
                const active = settings.leadMinutes === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!settings.enabled || !settings.notifyUpcoming}
                    onClick={() => handleLeadChange(opt.value)}
                    className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                      active
                        ? 'border-[#181a1d] bg-[#181a1d] text-white'
                        : 'border-[var(--tenant-border)] bg-white text-[#141619] hover:border-[#181a1d]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 py-4 cursor-pointer">
            <div className="flex items-start gap-2.5">
              <Volume2 className="mt-0.5 h-4 w-4 text-[#5c6066]" />
              <div>
                <p className="text-sm font-medium text-[#141619]">Sonido suave de aviso</p>
                <p className="text-xs text-[#5c6066]">Reproduce un tono breve cuando llega una nueva cita o alerta próxima.</p>
              </div>
            </div>
            <input
              type="checkbox"
              disabled={!settings.enabled}
              checked={settings.soundEnabled}
              onChange={(e) =>
                updateNotificationSettings(activeTenant.id, { soundEnabled: e.target.checked })
              }
              className="h-4 w-4 accent-[#181a1d] cursor-pointer disabled:opacity-40"
            />
          </label>
        </div>
      </section>

      <section className="card-flat p-6">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--tenant-border)] pb-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#141619]">
              Próximas alertas programadas
            </h3>
            <p className="text-xs text-[#5c6066]">
              Citas pendientes o aprobadas que dispararán un aviso {settings.leadMinutes} min antes.
            </p>
          </div>
          <span className="font-mono-num text-xs font-medium text-[#5c6066]">
            {upcomingAlerts.length}
          </span>
        </div>

        {upcomingAlerts.length === 0 ? (
          <p className="py-6 text-sm text-[#5c6066]">
            {settings.enabled && settings.notifyUpcoming
              ? 'No hay alertas futuras pendientes por programar en este momento.'
              : 'Activa las alertas previas para ver las notificaciones programadas.'}
          </p>
        ) : (
          <div className="mt-2 divide-y divide-[var(--tenant-border)]">
            {upcomingAlerts.map((item) => (
              <div key={item.key} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#141619] truncate">
                    {item.clientName} · {item.serviceName}
                  </p>
                  <p className="text-xs text-[#5c6066]">
                    Cita: {formatHumanDate(item.date)} a las {item.time} con {item.staffName}
                  </p>
                </div>
                <span className="font-mono-num text-xs font-medium text-[#141619] whitespace-nowrap shrink-0">
                  Alerta: {formatAlertTimeLabel(item.triggerAtMs)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
