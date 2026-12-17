import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/pages.css';
import { App } from './App';
import { engine } from './lib/engine';
import { initNative, isNative } from './lib/native';
import { useAppStore } from './lib/store';

// Mirror the FFmpeg singleton's state into the store so every screen can read
// engine status, progress and probed capabilities reactively.
engine.subscribe((state) => {
  useAppStore.setState({ engine: state });
});

function applyMotionPreference(reduced: boolean): void {
  document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
}

applyMotionPreference(useAppStore.getState().settings.reducedMotion);
useAppStore.subscribe((state, previous) => {
  if (state.settings.reducedMotion !== previous.settings.reducedMotion) {
    applyMotionPreference(state.settings.reducedMotion);
  }
});

const container = document.getElementById('root');
if (!container) throw new Error('InstaSharp root element was not found.');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

void initNative();

// Register the PWA service worker for production web builds only. It is
// skipped inside the Android shell (assets are bundled) and under automation.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !isNative() && !navigator.webdriver) {
  window.addEventListener('load', () => {
    const swUrl = new URL('sw.js', document.baseURI).href;
    navigator.serviceWorker.register(swUrl).catch((error) => {
      console.warn('[instasharp] Service worker registration skipped', error);
    });
  });
}
