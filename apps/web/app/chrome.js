'use client';
import { useI18n } from '@/lib/i18n';
import { BottomNav, OfflineBanner, SampleBanner, TopBar } from '@/components/ui/Shell';

export default function Chrome({ children }) {
  const { t } = useI18n();
  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        {t('nav.skip')}
      </a>
      <TopBar />
      <OfflineBanner />
      <SampleBanner />
      <main id="main" className="main" tabIndex={-1}>
        {children}
      </main>
      <div className="mobile-only">
        <BottomNav />
      </div>
    </div>
  );
}
