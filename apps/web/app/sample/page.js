'use client';
// A sample family with fictional banks. Loads the sample description and goes straight to the review step.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { api } from '@/lib/api';
import { ErrorNotice, Loading } from '@/components/ui/Shell';
import { sampleText } from './sample-text';

export default function SamplePage() {
  const { t, locale } = useI18n();
  const { dispatch } = useCase();
  const router = useRouter();
  const [error, setError] = useState(null);
  useEffect(() => {
    let cancelled = false;
    const text = sampleText(locale);
    dispatch({ type: 'SET_MODE', mode: 'sample' });
    api('/v1/intake/extract', { method: 'POST', body: { text } })
      .then((r) => {
        if (cancelled) return;
        dispatch({ type: 'INTAKE', patch: { method: 'description', text, extraction: r.extraction, decisions: {}, assetEdits: [], peopleEdits: [], newAssets: [], deceasedId: null } });
        router.replace('/review');
      })
      .catch((e) => !cancelled && setError(e));
    return () => {
      cancelled = true;
    };
  }, [locale, dispatch, router]);
  return (
    <div className="narrow stack">
      <h1>{t('intake.sample.title')}</h1>
      <p className="muted">{t('intake.sample.lead')}</p>
      {error ? <ErrorNotice error={error} /> : <Loading />}
    </div>
  );
}
