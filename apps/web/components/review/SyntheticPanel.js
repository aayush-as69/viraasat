'use client';
// Outcomes for synthetic cases only. Reviewers never open a family's files or case.
import { useEffect, useId, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { ErrorNotice, Loading, StatusBadge } from '@/components/ui/Shell';

export default function SyntheticPanel({ releases: given }) {
  const { t } = useI18n();
  const [releases, setReleases] = useState(given || null);
  const [rid, setRid] = useState('');
  const [version, setVersion] = useState('');
  const [compare, setCompare] = useState('');
  const [out, setOut] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const ids = { r: useId(), v: useId(), c: useId() };

  useEffect(() => {
    if (!given) api('/v1/review/releases').then((r) => setReleases(r.releases)).catch(setError);
  }, [given]);
  useEffect(() => {
    if (releases?.length && !rid) setRid(releases[0].release_id);
  }, [releases, rid]);
  const rel = useMemo(() => releases?.find((r) => r.release_id === rid), [releases, rid]);
  useEffect(() => {
    if (rel) {
      setVersion(rel.versions_detail.at(-1)?.version || '');
      setCompare('');
      setOut(null);
    }
  }, [rel]);

  async function run(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setOut(await api('/v1/review/synthetic-evaluate', { method: 'POST', body: { release_id: rid, version, compare_to_version: compare || null } }));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (!releases && !error) return <Loading />;
  return (
    <div className="stack">
      <p className="notice small">{t('review.synthetic.lead')}</p>
      <form onSubmit={run} className="v-form-grid card">
        <div>
          <label htmlFor={ids.r}>{t('review.synthetic.release')}</label>
          <select id={ids.r} value={rid} onChange={(e) => setRid(e.target.value)}>
            {(releases || []).map((r) => (
              <option key={r.release_id} value={r.release_id}>
                {r.release_id}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={ids.v}>{t('review.synthetic.version')}</label>
          <select id={ids.v} value={version} onChange={(e) => setVersion(e.target.value)}>
            {(rel?.versions_detail || []).map((v) => (
              <option key={v.version} value={v.version}>
                {v.version} · {t(`review.status.${v.status}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={ids.c}>
            {t('review.synthetic.compare')} <span className="muted small">({t('common.optional')})</span>
          </label>
          <select id={ids.c} value={compare} onChange={(e) => setCompare(e.target.value)}>
            <option value="">{t('review.synthetic.no_compare')}</option>
            {(rel?.versions_detail || [])
              .filter((v) => v.version !== version)
              .map((v) => (
                <option key={v.version} value={v.version}>
                  {v.version} · {t(`review.status.${v.status}`)}
                </option>
              ))}
          </select>
        </div>
        <div className="full">
          <button type="submit" className="btn primary" disabled={busy || !version}>
            {busy ? t('common.loading') : t('review.synthetic.run')}
          </button>
        </div>
      </form>
      <ErrorNotice error={error} />
      {out ? (
        <section aria-labelledby="syn-h" className="stack">
          <h2 id="syn-h">{t('review.synthetic.results', { v: out.version })}</h2>
          <p className="small muted">{t('review.synthetic.preview_only')}</p>
          <div className="rv-scroll">
            <table className="rv-table">
              <thead>
                <tr>
                  <th scope="col">{t('review.synthetic.case')}</th>
                  <th scope="col">{t('review.synthetic.outcomes')}</th>
                  {compare ? <th scope="col">{t('review.synthetic.diff', { v: compare })}</th> : null}
                </tr>
              </thead>
              <tbody>
                {out.cases.map((c) => (
                  <tr key={c.case}>
                    <td>
                      <strong>{c.case}</strong>
                      {c.description ? <div className="small muted">{typeof c.description === 'string' ? c.description : c.description.en}</div> : null}
                    </td>
                    <td>
                      <ul className="list-plain">
                        {c.results.map((r) => (
                          <li key={r.asset_id}>
                            <code>{r.asset_id}</code> <StatusBadge status={r.status} />
                            <div className="small muted">{r.rule_id || t('review.synthetic.no_rule')}</div>
                          </li>
                        ))}
                      </ul>
                    </td>
                    {compare ? (
                      <td>
                        {c.diff?.identical ? (
                          <span className="badge ok">{t('review.synthetic.same')}</span>
                        ) : (
                          <ul className="small" style={{ margin: 0, paddingLeft: '1.1em' }}>
                            {(c.diff?.changes || []).map((ch) => (
                              <li key={ch.asset_id}>
                                <code>{ch.asset_id}</code>: {t(`review.synthetic.change_${ch.change}`)}
                                {ch.before_status && ch.after_status ? ` (${t(`status.${ch.before_status}`)} → ${t(`status.${ch.after_status}`)})` : ''}
                                {ch.fields?.length ? ` · ${ch.fields.join(', ')}` : ''}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
