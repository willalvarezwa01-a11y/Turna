import {createRoot} from 'react-dom/client';
import {Capacitor} from '@capacitor/core';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {markWebUpdateAvailable, setSwRegistration, setWebUpdateController} from './lib/appUpdater';

if (!Capacitor.isNativePlatform()) {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      markWebUpdateAvailable();
    },
    onRegisteredSW(_swUrl, registration) {
      setSwRegistration(registration);
    },
  });
  setWebUpdateController(updateSW);
}

createRoot(document.getElementById('root')!).render(<App />);

