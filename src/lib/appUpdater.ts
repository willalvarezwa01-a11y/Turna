import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  compareSemver,
  CURRENT_APP_VERSION,
  parseGithubReleaseUpdate,
  parseGithubRepoSlug,
  parseServerVersionResponse,
} from '../utils/updateLogic';

const GITHUB_REPO_STORAGE_KEY = 'turna_github_repo_v1';

export interface AppUpdateState {
  currentVersion: string;
  isNative: boolean;
  checking: boolean;
  webUpdateAvailable: boolean;
  apkUpdateAvailable: boolean;
  latestVersion: string | null;
  apkDownloadUrl: string;
  notes: string;
  lastCheckedAt: string | null;
  githubRepo: string;
  error: string | null;
}

function readStoredGithubRepo(): string {
  try {
    const saved = localStorage.getItem(GITHUB_REPO_STORAGE_KEY) || '';
    const parsedSaved = parseGithubRepoSlug(saved);
    if (parsedSaved) return parsedSaved;
  } catch {
    // Ignore storage access failures
  }
  const envRepo = parseGithubRepoSlug(import.meta.env.VITE_GITHUB_REPO || '');
  return envRepo || '';
}

let state: AppUpdateState = {
  currentVersion: CURRENT_APP_VERSION,
  isNative: Capacitor.isNativePlatform(),
  checking: false,
  webUpdateAvailable: false,
  apkUpdateAvailable: false,
  latestVersion: null,
  apkDownloadUrl: '',
  notes: '',
  lastCheckedAt: null,
  githubRepo: typeof window !== 'undefined' ? readStoredGithubRepo() : '',
  error: null,
};

let webUpdateFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swRegistration: ServiceWorkerRegistration | undefined;
let autoCheckedOnce = false;
let inFlightCheck: Promise<AppUpdateState> | null = null;

const listeners = new Set<(next: AppUpdateState) => void>();

function emitState(patch: Partial<AppUpdateState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) {
    listener(state);
  }
}

export function getAppUpdateState(): AppUpdateState {
  return state;
}

export function setWebUpdateController(fn: (reloadPage?: boolean) => Promise<void>) {
  webUpdateFn = fn;
}

export function setSwRegistration(reg: ServiceWorkerRegistration | undefined) {
  swRegistration = reg;
}

export function markWebUpdateAvailable() {
  emitState({
    webUpdateAvailable: true,
    latestVersion: state.latestVersion || state.currentVersion,
  });
}

export function saveGithubRepo(raw: string): { ok: boolean; normalized: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    try {
      localStorage.removeItem(GITHUB_REPO_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    emitState({ githubRepo: '', error: null });
    return { ok: true, normalized: '' };
  }

  const normalized = parseGithubRepoSlug(trimmed);
  if (!normalized) {
    return {
      ok: false,
      normalized: '',
      error: 'Usa el formato usuario/repositorio o la URL completa de GitHub.',
    };
  }

  try {
    localStorage.setItem(GITHUB_REPO_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage errors
  }
  emitState({ githubRepo: normalized, error: null });
  return { ok: true, normalized };
}

async function fetchJsonNoStore(url: string): Promise<unknown> {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

export async function checkForUpdates(syncBaseUrl = ''): Promise<AppUpdateState> {
  if (inFlightCheck) return inFlightCheck;

  inFlightCheck = (async () => {
    emitState({ checking: true, error: null });

    const isNative = Capacitor.isNativePlatform();
    if (!isNative && swRegistration) {
      try {
        await swRegistration.update();
      } catch {
        // Ignore transient SW check errors
      }
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      emitState({
        checking: false,
        lastCheckedAt: new Date().toISOString(),
        error: 'Sin conexión a internet para buscar actualizaciones.',
      });
      return state;
    }

    let bestVersion: string | null = null;
    let bestApkUrl = '';
    let bestNotes = '';
    let serverSaysNewer = false;
    let githubSaysNewer = false;
    let effectiveRepo = state.githubRepo;
    let checkError: string | null = null;

    // 1) Check Turna server endpoint (or static /version.json on web)
    const serverEndpoint = syncBaseUrl
      ? `${syncBaseUrl.replace(/\/+$/, '')}/api/sync/app-version`
      : !isNative
        ? `/version.json?t=${Date.now()}`
        : '';

    if (serverEndpoint) {
      try {
        const payload = await fetchJsonNoStore(serverEndpoint);
        const parsed = parseServerVersionResponse(CURRENT_APP_VERSION, payload);
        if (parsed) {
          bestVersion = parsed.latestVersion;
          if (parsed.apkUrl) bestApkUrl = parsed.apkUrl;
          if (parsed.notes) bestNotes = parsed.notes;
          serverSaysNewer = parsed.hasUpdate;
        }
        const serverRepoRaw =
          payload && typeof payload === 'object' && 'githubRepo' in payload
            ? String((payload as { githubRepo?: unknown }).githubRepo || '')
            : '';
        const parsedServerRepo = parseGithubRepoSlug(serverRepoRaw);
        if (!effectiveRepo && parsedServerRepo) {
          effectiveRepo = parsedServerRepo;
        }
      } catch {
        if (!isNative && syncBaseUrl) {
          try {
            const fallbackPayload = await fetchJsonNoStore(`/version.json?t=${Date.now()}`);
            const parsed = parseServerVersionResponse(CURRENT_APP_VERSION, fallbackPayload);
            if (parsed) {
              bestVersion = parsed.latestVersion;
              if (parsed.apkUrl) bestApkUrl = parsed.apkUrl;
              if (parsed.notes) bestNotes = parsed.notes;
              serverSaysNewer = parsed.hasUpdate;
            }
          } catch {
            checkError = 'No se pudo consultar la versión en el servidor.';
          }
        } else {
          checkError = 'No se pudo conectar con el servidor para verificar la versión.';
        }
      }
    }

    // 2) Check GitHub Releases when a repo is configured (provides direct APK downloads)
    if (effectiveRepo) {
      try {
        const ghPayload = await fetchJsonNoStore(
          `https://api.github.com/repos/${effectiveRepo}/releases/latest`,
        );
        const ghParsed = parseGithubReleaseUpdate(CURRENT_APP_VERSION, ghPayload);
        if (ghParsed) {
          if (!bestVersion || compareSemver(bestVersion, ghParsed.latestVersion) >= 0) {
            bestVersion = ghParsed.latestVersion;
            if (ghParsed.downloadUrl) bestApkUrl = ghParsed.downloadUrl;
            if (ghParsed.notes) bestNotes = ghParsed.notes;
          }
          githubSaysNewer = ghParsed.hasUpdate;
          checkError = null;
        }
      } catch {
        // GitHub release may not exist yet or repo may be private; only surface error if server also failed
        if (!bestVersion && !checkError) {
          checkError = 'No se encontró una versión publicada en ese repositorio de GitHub.';
        }
      }
    }

    const latestIsNewer = Boolean(bestVersion && compareSemver(CURRENT_APP_VERSION, bestVersion) > 0);
    const webUpdateAvailable = !isNative && (state.webUpdateAvailable || serverSaysNewer || latestIsNewer);
    const apkUpdateAvailable =
      isNative && Boolean((githubSaysNewer || serverSaysNewer || latestIsNewer) && bestApkUrl);

    emitState({
      checking: false,
      webUpdateAvailable,
      apkUpdateAvailable,
      latestVersion: bestVersion || state.currentVersion,
      apkDownloadUrl: bestApkUrl,
      notes: bestNotes,
      lastCheckedAt: new Date().toISOString(),
      githubRepo: effectiveRepo,
      error: checkError,
    });

    return state;
  })().finally(() => {
    inFlightCheck = null;
  });

  return inFlightCheck;
}

export async function applyWebUpdate(): Promise<void> {
  if (Capacitor.isNativePlatform()) return;

  if (webUpdateFn) {
    try {
      await webUpdateFn(true);
      return;
    } catch {
      // Fallback to manual cache purge + reload below
    }
  }

  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
    if (swRegistration) {
      await swRegistration.update();
    }
  } catch {
    // Ignore cache clear failures and reload anyway
  }
  window.location.reload();
}

export function useAppUpdater(syncBaseUrl = '') {
  const [snapshot, setSnapshot] = useState<AppUpdateState>(state);

  useEffect(() => {
    const listener = (next: AppUpdateState) => setSnapshot(next);
    listeners.add(listener);
    setSnapshot(state);

    if (!autoCheckedOnce && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      autoCheckedOnce = true;
      void checkForUpdates(syncBaseUrl);
    }

    return () => {
      listeners.delete(listener);
    };
  }, [syncBaseUrl]);

  return {
    ...snapshot,
    checkNow: () => checkForUpdates(syncBaseUrl),
    applyWebUpdate,
    saveGithubRepo,
  };
}
