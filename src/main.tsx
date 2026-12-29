import React from 'react';
import ReactDOM from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import 'katex/dist/katex.min.css';
import './styles/tokens.css';
import './styles.css';
import './styles/themes.css';
import './styles/components.css';
import './styles/animations.css';
import './styles/print.css';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { setPendingSwUpdate } from './utils/pwa';

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <MotionConfig reducedMotion="user">
        <ErrorBoundary label="Trivial Application" retryLabel="Reload / Retry">
          <App />
        </ErrorBoundary>
      </MotionConfig>
    </React.StrictMode>
  );
}

// Register the PWA Service Worker only in production builds served over a secure
// origin (HTTPS or localhost/127.0.0.1), keeping local file:// opens error-free.
if (
  import.meta.env.PROD &&
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1')
) {
  const registerSw = () => {
    let refreshing = false;
    let lastUpdateCheckAt = Date.now();

    const notifyUpdateReady = (registration: ServiceWorkerRegistration) => {
      setPendingSwUpdate(registration);
      window.dispatchEvent(
        new CustomEvent('trivial:sw-update', { detail: { registration } })
      );
    };

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      const approved = Boolean(
        (window as unknown as { __trivialSwReloadApproved?: boolean }).__trivialSwReloadApproved
      );
      if (!approved || refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((registration) => {
        const watchInstalling = (sw: ServiceWorker | null) => {
          if (!sw) return;
          sw.addEventListener('statechange', () => {
            if (sw.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdateReady(registration);
            }
          });
        };
        if (registration.waiting && navigator.serviceWorker.controller) {
          notifyUpdateReady(registration);
        } else if (registration.installing) {
          watchInstalling(registration.installing);
        }
        registration.addEventListener('updatefound', () => {
          watchInstalling(registration.installing);
        });

        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && Date.now() - lastUpdateCheckAt > 60_000) {
            lastUpdateCheckAt = Date.now();
            registration.update().catch(() => {});
          }
        });
      })
      .catch(() => {
        // Ignore registration failures on restricted or ephemeral origins.
      });
  };

  if (document.readyState === 'complete') {
    registerSw();
  } else {
    window.addEventListener('load', registerSw, { once: true });
  }
}
