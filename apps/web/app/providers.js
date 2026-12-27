'use client';
import { useEffect } from 'react';
import { I18nProvider } from '@/lib/i18n';
import { CaseProvider } from '@/lib/store';

function useServiceWorker() {
  useEffect(() => {
    // Only production builds register it; the dev server rebuilds files constantly.
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
}

export default function Providers({ children }) {
  useServiceWorker();
  return (
    <I18nProvider>
      <CaseProvider>{children}</CaseProvider>
    </I18nProvider>
  );
}
