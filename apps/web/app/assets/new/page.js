'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import AssetForm from '@/components/claims/AssetForm';
import '@/components/claims/claims.css';

function NewAsset() {
  const { t } = useI18n();
  const params = useSearchParams();
  return (
    <div className="narrow stack">
      <h1>{t('assets.new_title')}</h1>
      <p className="muted">{t('assets.new_lead')}</p>
      <AssetForm initialCategory={params.get('category') || undefined} />
    </div>
  );
}
export default function Page() {
  return (
    <Suspense fallback={null}>
      <NewAsset />
    </Suspense>
  );
}
