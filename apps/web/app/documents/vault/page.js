'use client';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import VaultPanel from '@/components/documents/VaultPanel';
import DeviceSaver from '@/components/documents/DeviceSaver';
import '@/components/documents/documents.css';
import '@/components/claims/claims.css';

export default function VaultPage() {
  const { t } = useI18n();
  return (
    <div className="narrow stack">
      <Link className="btn ghost" href="/documents" style={{ alignSelf: 'flex-start' }}>
        ← {t('documents.title')}
      </Link>
      <header className="stack" style={{ '--space': '6px' }}>
        <h1>{t('documents.vault.title')}</h1>
        <p className="muted">{t('documents.vault.lead')}</p>
      </header>
      <DeviceSaver />
      <VaultPanel />
    </div>
  );
}
