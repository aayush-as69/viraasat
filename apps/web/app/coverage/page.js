'use client';
// Coverage by institution, from the policy releases the API serves. Real institutions stay "research"
// until a reviewer approves them; sample institutions are fictional.
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { api } from '@/lib/api';
import '@/components/claims/claims.css';

const TRACKING = ['unclaimed_deposit', 'other'];

export default function CoveragePage() {
  const { t, pick } = useI18n();
  const [caps, setCaps] = useState(null);
  const [cats, setCats] = useState(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState('all');
  useEffect(() => {
    Promise.all([api('/v1/capabilities'), api('/v1/categories')])
      .then(([c, k]) => (setCaps(c), setCats(k)))
      .catch(() => setFailed(true));
  }, []);
  const catName = (id) => pick((cats?.categories || []).find((c) => c.id === id)?.name) || id;
  const rows = useMemo(() => {
    const out = [];
    for (const r of caps?.releases || []) {
      const approvedReal = r.mode === 'real' && r.status === 'approved';
      for (const i of r.institutions || []) {
        const state = r.mode === 'sample' ? 'sample' : approvedReal && i.research_status === 'reviewed' ? 'reviewed' : i.research_status || 'research_pending';
        out.push({ key: `${r.release_id}:${i.id}`, name: pick(i.name), state, categories: i.categories || [] });
      }
    }
    return out;
  }, [caps, pick]);
  const shown = rows.filter((r) => filter === 'all' || (filter === 'reviewed' ? r.state === 'reviewed' : filter === 'sample' ? r.state === 'sample' : r.state !== 'reviewed' && r.state !== 'sample'));
  return (
    <article className="narrow stack info-page">
      <h1>{t('pages.coverage.title')}</h1>
      <p className="muted">{t('pages.coverage.lead')}</p>
      <fieldset className="fieldset">
        <legend>{t('pages.coverage.filter')}</legend>
        <div className="seg">
          {['all', 'reviewed', 'pending', 'sample'].map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {t(`pages.coverage.filter.${f}`)}
            </button>
          ))}
        </div>
      </fieldset>
      {failed ? <p className="notice error" role="alert">{t('pages.coverage.failed')}</p> : !caps ? <p className="muted">{t('pages.coverage.loading')}</p> : null}
      {caps && !rows.some((r) => r.state === 'reviewed') && (filter === 'all' || filter === 'reviewed') ? <p className="notice info">{t('pages.coverage.none_reviewed')}</p> : null}
      <ul className="stack" style={{ listStyle: 'none', padding: 0 }} aria-live="polite">
        {shown.map((r) => (
          <li key={r.key} className="card coverage-row">
            <strong>{r.name}</strong>
            <span className={`badge ${r.state === 'reviewed' ? 'ok' : r.state === 'sample' ? 'sample' : 'warn'}`} style={{ justifySelf: 'start' }}>
              {t(`pages.coverage.state.${r.state}`)}
            </span>
            {r.categories.length ? (
              <span className="small muted">
                {t('pages.coverage.categories')}: {r.categories.map(catName).join(', ')}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      <section className="stack" aria-labelledby="cov-track">
        <h2 id="cov-track">{t('pages.coverage.tracking_h')}</h2>
        <p>{t('pages.coverage.tracking')}</p>
        {cats ? <p className="small muted">{TRACKING.map(catName).join(' · ')}</p> : null}
      </section>
    </article>
  );
}
