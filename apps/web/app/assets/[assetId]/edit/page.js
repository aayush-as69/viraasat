'use client';
import { use } from 'react';
import { useI18n } from '@/lib/i18n';
import AssetForm from '@/components/claims/AssetForm';
import '@/components/claims/claims.css';

export default function EditAssetPage({ params }) {
  const { assetId } = use(params);
  const { t } = useI18n();
  return (
    <div className="narrow stack">
      <h1>{t('assets.edit_title')}</h1>
      <p className="muted">{t('assets.edit_lead')}</p>
      <AssetForm assetId={decodeURIComponent(assetId)} />
    </div>
  );
}
