import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { isNativeCapacitor } from './utils/fileExport.ts';
import './index.css';

// Recover automatically if a stale lazy-loaded chunk hash fails after a deployment/restart
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    const flag = 'reh_chunk_reload_once';
    try {
      if (!sessionStorage.getItem(flag)) {
        sessionStorage.setItem(flag, '1');
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  });
}

// Skip SW registration in dev/preview iframes and localhost so stale caches never cause white screens
const host = typeof window !== 'undefined' ? window.location.hostname : '';
const isPreviewOrLocal =
  host === 'localhost' ||
  host === '127.0.0.1' ||
  host.startsWith('ais-dev-');

if (!isNativeCapacitor() && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD && !isPreviewOrLocal) {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        const swFlag = 'reh_sw_refresh_once';
        try {
          if (!sessionStorage.getItem(swFlag)) {
            sessionStorage.setItem(swFlag, '1');
            void updateSW(true);
          }
        } catch {
          void updateSW(false);
        }
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void registration.update().catch(() => {
              // ignore offline update check failures
            });
          }
        });
      },
      onRegisterError(err) {
        console.warn('SW registration skipped:', err);
      },
    });
  } else {
    // In dev/preview mode, remove any lingering dev-sw / stale caches so preview never shows a blank page
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        for (const r of regs) {
          void r.unregister();
        }
      })
      .catch(() => null);
    if ('caches' in window) {
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => null);
    }
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  try {
    createRoot(rootEl).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>
    );
  } catch (err) {
    console.error('Fatal mount error:', err);
    rootEl.textContent = '';
    const box = document.createElement('div');
    box.className = 'min-h-screen flex items-center justify-center p-6 bg-[#F6F9F8] text-slate-900';
    const card = document.createElement('div');
    card.className = 'max-w-sm w-full rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-3';
    const title = document.createElement('h2');
    title.className = 'text-lg font-bold';
    title.textContent = 'পেজ লোড করতে সমস্যা হয়েছে';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'px-5 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-semibold';
    btn.textContent = 'ক্যাশ পরিষ্কার করে আবার লোড করুন';
    btn.onclick = () => {
      try {
        localStorage.removeItem('rajshahi_catalog_cache_v1');
        sessionStorage.clear();
      } catch {
        // ignore
      }
      window.location.reload();
    };
    card.appendChild(title);
    card.appendChild(btn);
    box.appendChild(card);
    rootEl.appendChild(box);
  }
}
