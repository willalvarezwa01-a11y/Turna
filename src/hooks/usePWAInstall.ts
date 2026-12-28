import { useEffect, useState, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

let deferredPromptCache: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPromptCache = event as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPromptCache = null;
    notifyListeners();
  });
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    nav.standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isAppleDevice = /iPad|iPhone|iPod/.test(ua);
  const isIPadOS =
    window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  return (isAppleDevice || isIPadOS) && !(window as Window & { MSStream?: unknown }).MSStream;
}

export function usePWAInstall() {
  const [isInstallable, setIsInstallable] = useState<boolean>(() => deferredPromptCache !== null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isIOS] = useState<boolean>(() => detectIOS());

  useEffect(() => {
    const syncState = () => {
      setIsInstallable(deferredPromptCache !== null);
      setIsInstalled(detectStandalone());
    };

    listeners.add(syncState);

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleMediaChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setIsInstalled(true);
        deferredPromptCache = null;
        setIsInstallable(false);
      }
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setIsInstallable(false);
    };

    window.addEventListener('appinstalled', handleInstalled);
    mediaQuery.addEventListener('change', handleMediaChange);
    syncState();

    return () => {
      listeners.delete(syncState);
      window.removeEventListener('appinstalled', handleInstalled);
      mediaQuery.removeEventListener('change', handleMediaChange);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = deferredPromptCache;
    if (!promptEvent) return 'unavailable';

    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      deferredPromptCache = null;
      setIsInstallable(false);
      setIsInstalled(true);
    } else {
      deferredPromptCache = null;
      setIsInstallable(false);
    }
    notifyListeners();
    return outcome;
  }, []);

  return {
    isInstallable,
    isInstalled,
    isIOS: isIOS && !isInstalled,
    install,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
