'use client';
import { use } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import ClaimDetail from '@/components/claims/ClaimDetail';
import '@/components/claims/claims.css';

export default function ClaimPage({ params }) {
  const { assetId } = use(params);
  const { t } = useI18n();
  return (
    <div className="narrow-wide stack">
      <Link className="btn ghost" href="/claims" style={{ alignSelf: 'flex-start' }}>
        ← {t('claims.detail.back_to_list')}
      </Link>
      <ClaimDetail assetId={decodeURIComponent(assetId)} />
    </div>
  );
}
