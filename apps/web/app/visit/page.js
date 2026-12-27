'use client';
// Prepare a printable sheet for one bank or office visit: what to ask, what to bring, and space for the receipt.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useCase, evalBody } from '@/lib/store';
import { api } from '@/lib/api';
import { ErrorNotice } from '@/components/ui/Shell';
import { SampleWatermark } from '@/components/claims/PlanBits';
import '@/components/claims/claims.css';

export default function VisitPage() {
  const { t, pick, locale } = useI18n();
  const { state, capabilities } = useCase();
  const names = useMemo(() => Object.fromEntries((capabilities?.releases || []).flatMap((r) => r.institutions.map((i) => [i.id, i.name]))), [capabilities]);
  const plan = state.plan;
  const institutions = useMemo(() => {
    const map = new Map();
    for (const r of plan?.results || []) {
      if (!r.institution_id || r.institution_id === 'unknown') continue;
      if (!map.has(r.institution_id)) map.set(r.institution_id, []);
      map.get(r.institution_id).push(r);
    }
    return [...map.entries()];
  }, [plan]);
  const [inst, setInst] = useState('');
  const [lang, setLang] = useState(locale === 'hi' || locale === 'mr' ? 'hi' : 'en');
  const [redacted, setRedacted] = useState(true);
  const [appendix, setAppendix] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!inst && institutions[0]) setInst(institutions[0][0]);
  }, [inst, institutions]);

  if (!state.facts || !plan) {
    return (
      <div className="narrow stack">
        <h1>{t('visit.title')}</h1>
        <p>{t('visit.empty')}</p>
        <Link className="btn primary" href="/start">
          {t('claims.home.empty_start')}
        </Link>
      </div>
    );
  }
  const body = (format) => evalBody(state, { statuses: state.statuses, institution_id: inst, lang, redacted, include_appendix: appendix, receipt_space: true, format });
  const download = async () => {
    setBusy('pdf');
    setError(null);
    try {
      const res = await api('/v1/print/visit-sheet', { method: 'POST', body: body('pdf'), raw: true, timeoutMs: 60000 });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `viraasat-visit-${inst}-${lang}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      setError(e);
    } finally {
      setBusy('');
    }
  };
  const showPreview = async () => {
    setBusy('preview');
    setError(null);
    try {
      const res = await api('/v1/print/visit-sheet', { method: 'POST', body: body('html'), raw: true });
      setPreview(await res.text());
    } catch (e) {
      setError(e);
    } finally {
      setBusy('');
    }
  };
  const chosen = institutions.find(([id]) => id === inst)?.[1] || [];

  return (
    <div className="narrow-wide stack">
      <header className="stack" style={{ '--space': '6px' }}>
        <h1>{t('visit.title')}</h1>
        <p className="muted">{t('visit.lead')}</p>
      </header>
      <SampleWatermark plan={plan} />
      {institutions.length === 0 ? <p className="notice">{t('visit.no_institution')}</p> : null}
      <fieldset className="fieldset-plain stack" style={{ '--space': '8px' }}>
        <legend>{t('visit.which')}</legend>
        {institutions.map(([id, rs]) => (
          <label key={id} className="choice radio-card">
            <input type="radio" name="inst" checked={inst === id} onChange={() => (setInst(id), setPreview(''))} />
            <span>
              <strong>{pick(names[id]) || pick(rs[0].title).split(' · ')[0]}</strong>
              <span className="small muted" style={{ display: 'block' }}>
                {t('visit.claims_n', { n: rs.length })}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {chosen.some((r) => r.coverage !== 'reviewed' && r.coverage !== 'sample') ? <p className="notice warn">{t('visit.not_reviewed_note')}</p> : null}
      <fieldset className="fieldset-plain stack" style={{ '--space': '8px' }}>
        <legend>{t('visit.options')}</legend>
        <div className="seg" role="group" aria-label={t('visit.lang')}>
          {['en', 'hi'].map((l) => (
            <button key={l} type="button" aria-pressed={lang === l} onClick={() => (setLang(l), setPreview(''))}>
              {t(`visit.lang.${l}`)}
            </button>
          ))}
        </div>
        <label className="choice-inline">
          <input type="checkbox" checked={redacted} onChange={(e) => (setRedacted(e.target.checked), setPreview(''))} />
          {t('visit.redacted')}
        </label>
        <label className="choice-inline">
          <input type="checkbox" checked={appendix} onChange={(e) => (setAppendix(e.target.checked), setPreview(''))} />
          {t('visit.appendix')}
        </label>
      </fieldset>
      <ErrorNotice error={error} />
      <div className="row">
        <button type="button" className="btn primary" onClick={download} disabled={!inst || !!busy}>
          {busy === 'pdf' ? t('visit.making') : t('visit.download')}
        </button>
        <button type="button" className="btn" onClick={showPreview} disabled={!inst || !!busy}>
          {busy === 'preview' ? t('visit.making') : t('visit.preview')}
        </button>
      </div>
      <p className="small muted">{t('visit.privacy')}</p>
      {preview ? (
        <iframe title={t('visit.preview_title')} className="visit-preview" sandbox="" srcDoc={preview} />
      ) : null}
    </div>
  );
}
