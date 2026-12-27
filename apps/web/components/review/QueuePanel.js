'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { ErrorNotice, Loading } from '@/components/ui/Shell';
import { fmt } from '@/components/family/TaskComments';
import { checkKind, diffCounts, lineDiff } from './logic';

export function Legend({ legend }) {
  const { t } = useI18n();
  return (
    <dl className="rv-legend" aria-label={t('review.legend.title')}>
      {['fetch', 'text_match', 'approval'].map((k) => (
        <div key={k}>
          <dt>
            <span className={`rv-kind ${k}`}>{t(`review.legend.${k}`)}</span>
          </dt>
          <dd>{legend?.[k] ? t(`review.legend.${k}_def`) : t(`review.legend.${k}_def`)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function KindBadge({ outcome }) {
  const { t } = useI18n();
  const kind = checkKind(outcome);
  return <span className={`rv-kind ${kind}`}>{t(`review.outcome.${outcome}`) === `review.outcome.${outcome}` ? outcome : t(`review.outcome.${outcome}`)}</span>;
}

export default function QueuePanel() {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null);
    api('/v1/review/queue').then(setData).catch(setError);
  }, []);
  useEffect(load, [load]);

  if (error) return <ErrorNotice error={error} onRetry={load} />;
  if (!data) return <Loading />;
  return (
    <div className="stack">
      <Legend legend={data.legend} />
      <p className="small">{t('review.queue.never_refresh')}</p>
      <section className="stack" aria-labelledby="q-changes">
        <div className="rv-head">
          <h2 id="q-changes" style={{ margin: 0 }}>{t('review.queue.changes', { n: data.changes.length })}</h2>
          <button type="button" className="btn" onClick={load}>{t('review.queue.reload')}</button>
        </div>
        {!data.changes.length ? <p className="muted">{t('review.queue.no_changes')}</p> : null}
        {data.changes.map((c, i) => (
          <ChangeItem key={`${c.source_id}-${c.checked_at}-${i}`} item={c} />
        ))}
      </section>
      <section className="stack" aria-labelledby="q-failed">
        <h2 id="q-failed">{t('review.queue.failed', { n: data.failed_checks.length })}</h2>
        <p className="small muted">{t('review.queue.failed_note')}</p>
        {!data.failed_checks.length ? <p className="muted">{t('review.queue.no_failed')}</p> : null}
        {data.failed_checks.length ? (
          <div className="rv-scroll">
            <table className="rv-table">
              <thead>
                <tr>
                  <th scope="col">{t('review.queue.source')}</th>
                  <th scope="col">{t('review.queue.outcome')}</th>
                  <th scope="col">{t('review.queue.error')}</th>
                  <th scope="col">{t('review.queue.when')}</th>
                </tr>
              </thead>
              <tbody>
                {data.failed_checks.map((f, i) => (
                  <tr key={i}>
                    <td><code>{f.source_id}</code></td>
                    <td><KindBadge outcome={f.outcome} /></td>
                    <td>{f.error || '—'}</td>
                    <td><time dateTime={f.at}>{fmt(f.at)}</time></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function ChangeItem({ item }) {
  const { t } = useI18n();
  const rows = lineDiff(item.old_text, item.new_text);
  const counts = diffCounts(rows);
  const [onlyChanges, setOnlyChanges] = useState(true);
  const shown = onlyChanges ? rows.filter((r) => r.mark !== 'same') : rows;
  return (
    <article className="rv-release stack">
      <div className="rv-head">
        <h3 style={{ margin: 0 }}><code>{item.source_id}</code></h3>
        <KindBadge outcome={item.outcome} />
      </div>
      <dl className="kv small">
        <dt>{t('review.queue.when')}</dt>
        <dd><time dateTime={item.checked_at}>{fmt(item.checked_at)}</time> · {t(`review.method.${item.method}`)}</dd>
        <dt>{t('review.queue.affected')}</dt>
        <dd>{item.affected_rules.length ? item.affected_rules.map((a) => `${a.release_id} / ${a.rule_id}`).join(', ') : t('review.queue.no_rules')}</dd>
        <dt>{t('review.queue.impacted')}</dt>
        <dd>{t('review.queue.impacted_n', { n: item.impacted_cases })}</dd>
        <dt>{t('review.queue.forms')}</dt>
        <dd>{item.form_references?.length ? item.form_references.join(', ') : '—'}</dd>
        <dt>{t('review.queue.counts')}</dt>
        <dd>{t('review.queue.counts_v', counts)}</dd>
      </dl>
      <p className="small notice" style={{ margin: 0 }}>{t('review.queue.not_approval')}</p>
      {item.old_text === null ? <p className="small muted" style={{ margin: 0 }}>{t('review.queue.first_copy')}</p> : null}
      <label className="v-check" style={{ marginTop: 0 }}>
        <input type="checkbox" checked={onlyChanges} onChange={(e) => setOnlyChanges(e.target.checked)} />
        <span>{t('review.queue.only_changes')}</span>
      </label>
      <div className="rv-diff-wrap" tabIndex={0} role="region" aria-label={t('review.queue.diff_aria', { id: item.source_id })}>
        <table className="rv-diff">
          <thead>
            <tr>
              <th scope="col">{t('review.queue.old')}</th>
              <th scope="col">{t('review.queue.new')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={i} className={r.mark}>
                <td className="old">
                  {r.mark === 'removed' || r.mark === 'changed' ? <span className="sr-only">{t('review.queue.removed')} </span> : null}
                  {r.old}
                </td>
                <td className="new">
                  {r.mark === 'added' || r.mark === 'changed' ? <span className="sr-only">{t('review.queue.added')} </span> : null}
                  {r.new}
                </td>
              </tr>
            ))}
            {!shown.length ? (
              <tr>
                <td colSpan={2}>{t('review.queue.no_line_changes')}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </article>
  );
}
