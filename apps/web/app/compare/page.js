'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import WhatIf from '@/components/claims/WhatIf';
import '@/components/claims/claims.css';

function Compare() {
  const { t } = useI18n();
  const params = useSearchParams();
  return (
    <div className="narrow-wide stack">
      <h1>{t('whatif.title')}</h1>
      <p className="muted">{t('whatif.lead')}</p>
      <WhatIf initialAsset={params.get('asset') || undefined} />
    </div>
  );
}
export default function Page() {
  return (
    <Suspense fallback={null}>
      <Compare />
    </Suspense>
  );
}
