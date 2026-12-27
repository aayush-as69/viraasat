'use client';
// Shows what changed in the plan after a correction, using POST /v1/plans/diff on the previous and new plan.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { ErrorNotice, StatusBadge } from '@/components/ui/Shell';

export default function DiffSummary({ revision, onDone }) {
  const { t, pick } = useI18n();
  const { state, evaluating, evalError } = useCase();
  const [diff, setDiff] = useState(null);
  const [error, setError] = useState(null);

  const after = state.planHistory.find((p) => p.revision === revision)?.plan || null;
  const before = [...state.planHistory].filter((p) => p.revision < revision).sort((a, b) => b.revision - a.revision)[0]?.plan || null;

  useEffect(() => {
    if (!after) return;
    if (!before) {
      setDiff({ first: true });
      return;
    }
    let alive = true;
    api('/v1/plans/diff', { method: 'POST', body: { before, after } })
      .then((d) => alive && setDiff(d))
      .catch((e) => alive && setError(e));
    return () => {
      alive = false;
    };
  }, [after, before]);

  const titleOf = (assetId, plan) => pick(plan?.results?.find((r) => r.asset_id === assetId)?.title) || pick(plan?.leads?.find((l) => l.asset_id === assetId)?.title) || assetId;

  return (
    <section className="card stack" aria-labelledby="diff-h" role="status" aria-live="polite">
      <h2 id="diff-h" className="section-title">
        {t('claims.diff.title', { n: revision })}
      </h2>
      {evalError ? <ErrorNotice error={evalError} /> : null}
      {!after || evaluating ? <p className="muted">{t('claims.diff.updating')}</p> : null}
      {error ? <ErrorNotice error={error} /> : null}
      {diff?.first ? <p>{t('claims.diff.first')}</p> : null}
      {diff && !diff.first ? (
        diff.identical ? (
          <p>{t('claims.diff.identical')}</p>
        ) : (
          <ul className="list-plain diff-list">
            {diff.changes.map((c) => (
              <li key={c.asset_id} className="card quiet">
                <strong>{titleOf(c.asset_id, c.change === 'removed' ? before : after)}</strong>
                <p className="small" style={{ margin: '4px 0' }}>
                  {t(`claims.diff.change.${c.change}`)}
                </p>
                {c.before_status && c.after_status && c.before_status !== c.after_status ? (
                  <p className="row small" style={{ gap: 6, margin: 0 }}>
                    <StatusBadge status={c.before_status} /> → <StatusBadge status={c.after_status} />
                  </p>
                ) : null}
                {c.fields?.length ? <p className="small muted" style={{ margin: '4px 0 0' }}>{t('claims.diff.fields', { list: c.fields.map((f) => t(`claims.diff.field.${f}`)).join(', ') })}</p> : null}
                {c.documents_added?.length ? <p className="small" style={{ margin: '4px 0 0' }}>{t('claims.diff.docs_added', { n: c.documents_added.length })}</p> : null}
                {c.documents_removed?.length ? <p className="small" style={{ margin: '4px 0 0' }}>{t('claims.diff.docs_removed', { n: c.documents_removed.length })}</p> : null}
                {c.sources_added?.length || c.sources_removed?.length ? (
                  <p className="small muted" style={{ margin: '4px 0 0' }}>
                    {t('claims.diff.sources', { added: c.sources_added?.length || 0, removed: c.sources_removed?.length || 0 })}
                  </p>
                ) : null}
                {c.change !== 'removed' ? (
                  <Link href={`/claims/${encodeURIComponent(c.asset_id)}`} className="small">
                    {t('claims.diff.open')}
                  </Link>
                ) : null}
              </li>
            ))}
            {diff.leads_added?.length ? <li className="small">{t('claims.diff.leads_added', { n: diff.leads_added.length })}</li> : null}
            {diff.leads_removed?.length ? <li className="small">{t('claims.diff.leads_removed', { n: diff.leads_removed.length })}</li> : null}
          </ul>
        )
      ) : null}
      <p className="small muted">{t('claims.diff.kept')}</p>
      {onDone ? (
        <button type="button" className="btn" onClick={onDone}>
          {t('common.close')}
        </button>
      ) : null}
    </section>
  );
}
