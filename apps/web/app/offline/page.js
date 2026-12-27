'use client';
import { useI18n } from '@/lib/i18n';

export default function OfflinePage() {
  const { t } = useI18n();
  return (
    <article className="narrow stack info-page">
      <h1>{t('pages.offline.title')}</h1>
      <p>{t('pages.offline.body')}</p>
      <button type="button" className="btn primary" onClick={() => window.location.reload()} style={{ alignSelf: 'flex-start' }}>
        {t('pages.offline.retry')}
      </button>
    </article>
  );
}
