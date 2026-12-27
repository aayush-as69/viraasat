'use client';
// Official sources: what was checked, when and how. A check never changes a verification date or an approval.
import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { ErrorNotice, Loading } from '@/components/ui/Shell';

export default function SourceTools({ user }) {
  const { t, locale } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  const [manualFor, setManualFor] = useState(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const load = useCallback(() => {
    setError(null);
    api('/v1/sources').then(setData).catch(setError);
  }, []);
  useEffect(load, [load]);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api('/v1/review/monitor/run', { method: 'POST', timeoutMs: 120000 });
      setReport(r.report);
      load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const saveManual = async (e) => {
    e.preventDefault();
    try {
      const r = await api(`/v1/review/sources/${encodeURIComponent(manualFor)}/manual`, { method: 'POST', body: { text } });
      setNote(r.note);
      setManualFor(null);
      setText('');
      load();
    } catch (er) {
      setError(er);
    }
  };

  if (!data && !error) return <Loading />;
  return (
    <div className="stack">
      <p className="muted">{t('review.sources.lead')}</p>
      <ErrorNotice error={error} onRetry={load} />
      {user?.is_policy_editor ? (
        <button type="button" className="btn" onClick={run} disabled={busy}>
          {busy ? t('review.sources.running') : t('review.sources.run')}
        </button>
      ) : null}
      {report ? (
        <p className="notice info" role="status">
          {t('review.sources.report', { checked: report.length, fetched: report.filter((r) => r.outcome === 'fetched' || r.outcome === 'unchanged' || r.outcome === 'changed').length, failed: report.filter((r) => r.error).length })}
        </p>
      ) : null}
      {note ? <p className="notice info">{note}</p> : null}
      <ul className="list-plain stack">
        {(data?.sources || []).map((s) => (
          <li key={s.id} className="card stack" style={{ '--space': '6px' }}>
            <p style={{ margin: 0 }}>
              <strong>{s.title}</strong>
            </p>
            <p className="small muted" style={{ margin: 0 }}>
              {s.publisher} · {s.url}
            </p>
            {s.build_research ? (
              <p className="small" style={{ margin: 0 }}>
                {t('review.sources.research', { date: formatDate(s.build_research.date, locale), result: s.build_research.result })} {s.build_research.note}
              </p>
            ) : null}
            <p className="small" style={{ margin: 0 }}>
              {s.last_successful_fetch ? t('review.sources.last_fetch', { date: formatDate(s.last_successful_fetch, locale) }) : t('review.sources.never_fetched')}
            </p>
            {(s.recent_checks || []).slice(0, 3).map((c) => (
              <p key={c.id} className="small muted" style={{ margin: 0 }}>
                {formatDate(c.checked_at, locale)} · {c.method} · {c.outcome}
              </p>
            ))}
            {user?.is_policy_editor ? (
              manualFor === s.id ? (
                <form className="stack" onSubmit={saveManual}>
                  <label>
                    {t('review.sources.manual_label')}
                    <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} minLength={20} />
                  </label>
                  <p className="small muted">{t('review.sources.manual_help')}</p>
                  <div className="row">
                    <button className="btn primary" type="submit" disabled={text.trim().length < 20}>
                      {t('common.save')}
                    </button>
                    <button className="btn ghost" type="button" onClick={() => setManualFor(null)}>
                      {t('common.cancel')}
                    </button>
                  </div>
                </form>
              ) : (
                <button type="button" className="btn ghost small" onClick={() => setManualFor(s.id)}>
                  {t('review.sources.manual')}
                </button>
              )
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
