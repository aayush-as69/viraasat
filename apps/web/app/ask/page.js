'use client';
// Questions: pick one claim and ask about it, plus a summary of the family's own progress across claims.
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import AskPanel from '@/components/ask/AskPanel';
import { progressSummary } from '@/components/ask/ask-logic';
import Icon, { CATEGORY_ICON } from '@/components/ui/Icon';
import { EmptyState, ErrorNotice, Loading, StatusBadge } from '@/components/ui/Shell';
import '@/components/ask/ask.css';

export default function AskPage() {
  const { t, pick } = useI18n();
  const { state, evaluating, evalError } = useCase();
  const results = useMemo(() => state.plan?.results || [], [state.plan]);
  const [assetId, setAssetId] = useState(null);

  useEffect(() => {
    if (!results.length) return;
    if (!assetId || !results.some((r) => r.asset_id === assetId)) setAssetId(results[0].asset_id);
  }, [results, assetId]);

  if (!state.facts) {
    return (
      <div className="narrow stack">
        <h1>{t('ask.page.title')}</h1>
        <EmptyState>{t('ask.no_facts')}</EmptyState>
        <Link className="btn primary" href="/start">{t('ask.start_link')}</Link>
      </div>
    );
  }

  const summary = progressSummary(state.plan, state.claims, state.tasks, state.reminders);
  const current = results.find((r) => r.asset_id === assetId);

  return (
    <div className="narrow stack">
      <h1>{t('ask.page.title')}</h1>
      <p className="muted">{t('ask.page.lead')}</p>
      {evalError ? <ErrorNotice error={evalError} /> : null}
      {!state.plan ? (evaluating ? <p role="status" className="muted">{t('ask.page.evaluating')}</p> : <Loading />) : null}

      {results.length ? (
        <fieldset className="card" style={{ border: '1px solid var(--line)' }}>
          <legend className="ask-legend"><strong>{t('ask.page.pick_label')}</strong></legend>
          <div className="ask-claim-pick" role="radiogroup" aria-label={t('ask.page.pick_label')}>
            {results.map((r) => (
              <button
                key={r.asset_id}
                type="button"
                role="radio"
                aria-checked={r.asset_id === assetId}
                className="choice"
                onClick={() => setAssetId(r.asset_id)}
              >
                <Icon name={CATEGORY_ICON[r.category] || 'other'} size={26} />
                <span>
                  <strong>{pick(r.title)}</strong>
                  <br />
                  <StatusBadge status={r.status} />
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      ) : state.plan ? (
        <EmptyState>{t('ask.page.no_plan')}</EmptyState>
      ) : null}

      {current ? (
        <>
          <p className="small muted" aria-live="polite">{t('ask.page.asking_about', { name: pick(current.title) })}</p>
          <AskPanel key={current.asset_id} assetId={current.asset_id} />
        </>
      ) : null}

      {state.plan ? (
        <section className="card" aria-labelledby="progress-title">
          <h2 id="progress-title">{t('ask.page.progress_title')}</h2>
          <p className="small muted">{t('ask.page.progress_lead')}</p>
          <table className="ask-progress-table small">
            <thead>
              <tr>
                <th scope="col">{t('ask.page.col_claim')}</th>
                <th scope="col">{t('ask.page.col_status')}</th>
                <th scope="col">{t('ask.page.col_stage')}</th>
                <th scope="col">{t('ask.page.col_tasks')}</th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((r) => (
                <tr key={r.asset_id}>
                  <td><strong>{pick(r.title)}</strong></td>
                  <td data-label={t('ask.page.col_status')}><StatusBadge status={r.status} /></td>
                  <td data-label={t('ask.page.col_stage')}>
                    {t(`ask.stage.${r.stage}`)}
                    {r.lastEventAt ? <span className="muted"> · {t('ask.page.last_update', { date: String(r.lastEventAt).slice(0, 10) })}</span> : null}
                  </td>
                  <td data-label={t('ask.page.col_tasks')}>{r.openTasks}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small" style={{ marginTop: 12 }}>
            {t('ask.page.totals', { tasks: summary.openTasks, reminders: summary.openReminders, leads: summary.leads })}
          </p>
          <div className="row">
            <Link className="btn" href="/reminders"><Icon name="calendar" /> {t('ask.page.open_reminders')}</Link>
            <Link className="btn" href="/letters"><Icon name="letter" /> {t('ask.page.letters')}</Link>
          </div>
        </section>
      ) : null}
      <p className="small muted">{t('disclaimer.short')}</p>
    </div>
  );
}
