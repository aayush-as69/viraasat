'use client';
import { useCallback, useEffect, useId, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { ErrorNotice, Loading } from '@/components/ui/Shell';
import ConfirmDialog from '@/components/family/ConfirmDialog';
import { fmt } from '@/components/family/TaskComments';
import { STATUS_TONE, availableTransitions, parseDraft } from './logic';

export default function ReleasesPanel({ user, onLoaded }) {
  const { t, pick } = useI18n();
  const [releases, setReleases] = useState(null);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(null); // {release_id, version, to}
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const noteId = useId();

  const load = useCallback(() => {
    setError(null);
    return api('/v1/review/releases')
      .then((r) => {
        setReleases(r.releases);
        onLoaded?.(r.releases);
      })
      .catch(setError);
  }, [onLoaded]);

  useEffect(() => {
    load();
  }, [load]);

  async function move() {
    setBusy(true);
    setError(null);
    try {
      const r = await api(`/v1/review/releases/${encodeURIComponent(pending.release_id)}/${encodeURIComponent(pending.version)}/transition`, {
        method: 'POST',
        body: { to: pending.to, note: note.trim() },
      });
      setSaid(t('review.releases.moved', { version: r.version, status: t(`review.status.${r.status}`), active: r.active || '—' }));
      setPending(null);
      setNote('');
      await load();
    } catch (e) {
      setError(e);
      setPending(null);
    } finally {
      setBusy(false);
    }
  }

  if (!releases && !error) return <Loading />;
  return (
    <div className="stack">
      <div role="status" aria-live="polite">
        {said ? <p className="notice">{said}</p> : null}
      </div>
      {error ? (
        <div className="notice danger" role="alert">
          <p style={{ margin: 0 }}>{error.status === 403 ? t('review.err.forbidden') : error.status === 422 ? t('review.err.invalid') : t('state.error')}</p>
          {error.message ? <p className="small" style={{ margin: '4px 0 0' }}>{t('review.err.server_said', { msg: error.message })}</p> : null}
          {error.details?.unchecked ? <p className="small" style={{ margin: '4px 0 0' }}>{t('review.err.unchecked', { list: error.details.unchecked.join(', ') })}</p> : null}
        </div>
      ) : null}
      <p className="small muted">{t('review.releases.lead')}</p>
      {(releases || []).map((rel) => (
        <article key={rel.release_id} className="rv-release" aria-labelledby={`rel-${rel.release_id}`}>
          <div className="rv-head">
            <h2 id={`rel-${rel.release_id}`} style={{ margin: 0, fontSize: '1.15rem' }}>{pick(rel.title)}</h2>
            <span className={`badge ${rel.mode === 'sample' ? 'sample' : ''}`}>{rel.mode === 'sample' ? t('review.mode.sample') : t('review.mode.real')}</span>
          </div>
          <dl className="kv small" style={{ marginTop: 8 }}>
            <dt>{t('review.releases.id')}</dt>
            <dd><code>{rel.release_id}</code></dd>
            <dt>{t('review.releases.active')}</dt>
            <dd>{rel.version} · {t(`review.status.${rel.status}`)}</dd>
            <dt>{t('review.releases.cases')}</dt>
            <dd>{t('review.releases.cases_n', { n: rel.cases_using ?? 0 })}</dd>
            <dt>{t('review.releases.institutions')}</dt>
            <dd>{rel.institutions.map((i) => pick(i.name)).join(', ')}</dd>
          </dl>
          {[...rel.versions_detail].reverse().map((v) => {
            const moves = availableTransitions(v.status, user, v);
            return (
              <section key={v.version} className="rv-version" aria-label={t('review.releases.version_aria', { v: v.version })}>
                <div className="row">
                  <strong>{v.version}</strong>
                  <span className={`badge ${STATUS_TONE[v.status] || ''}`}>{t(`review.status.${v.status}`)}</span>
                  <span className="small muted">{t('review.releases.rules_n', { n: v.rules })}</span>
                </div>
                {v.approvals?.length ? (
                  <p className="small" style={{ margin: '6px 0 0' }}>
                    {t('review.releases.approvals')}{' '}
                    {v.approvals.map((a, i) => (
                      <span key={i}>
                        {a.reviewer_id === 'preview-only' ? t('review.releases.preview_only') : t('review.releases.approved_by', { who: a.reviewer_id, when: fmt(a.approved_at) })}
                        {i < v.approvals.length - 1 ? '; ' : ''}
                      </span>
                    ))}
                  </p>
                ) : (
                  <p className="small muted" style={{ margin: '6px 0 0' }}>{v.mode === 'sample' ? t('review.releases.sample_approval') : t('review.releases.no_approval')}</p>
                )}
                {v.history?.length ? (
                  <details>
                    <summary className="btn ghost" style={{ paddingLeft: 0 }}>{t('review.releases.history', { n: v.history.length })}</summary>
                    <ol className="rv-history">
                      {v.history.map((h, i) => (
                        <li key={i}>
                          <time dateTime={h.at}>{fmt(h.at)}</time> · {h.from ? t(`review.status.${h.from}`) : t('review.releases.created')} → {t(`review.status.${h.to}`)}
                          {h.test_environment ? ` · ${t('review.releases.test_env')}` : ''}
                          {h.note ? ` · “${h.note}”` : ''}
                        </li>
                      ))}
                    </ol>
                  </details>
                ) : (
                  <p className="small muted" style={{ margin: '4px 0 0' }}>{t('review.releases.no_history')}</p>
                )}
                {moves.length ? (
                  <div className="row" style={{ marginTop: 8 }}>
                    {moves.map((mv) => (
                      <button
                        key={mv.to}
                        type="button"
                        className={`btn ${mv.to === 'rolled_back' || mv.to === 'suspended' ? 'danger' : mv.to === 'approved' ? 'primary' : ''}`}
                        disabled={Boolean(mv.blockedReason)}
                        title={mv.blockedReason ? t(`review.blocked.${mv.blockedReason}`) : undefined}
                        onClick={() => {
                          setNote('');
                          setPending({ release_id: rel.release_id, version: v.version, to: mv.to, mode: v.mode });
                        }}
                      >
                        {t(`review.move.${v.status}_${mv.to}`)}
                      </button>
                    ))}
                    {moves.some((mv) => mv.blockedReason) ? <p className="small muted" style={{ margin: 0 }}>{t('review.blocked.own_work')}</p> : null}
                  </div>
                ) : null}
              </section>
            );
          })}
        </article>
      ))}
      {user.is_policy_editor ? <DraftForm onDone={load} /> : null}
      <ConfirmDialog
        open={!!pending}
        busy={busy}
        danger={pending?.to === 'rolled_back' || pending?.to === 'suspended'}
        title={pending ? t('review.confirm.title', { version: pending.version, to: t(`review.status.${pending.to}`) }) : ''}
        confirmLabel={pending ? t(`review.move.confirm_${pending.to}`) : ''}
        onCancel={() => setPending(null)}
        onConfirm={move}
        requireAck={pending?.to === 'approved'}
        ackLabel={t('review.confirm.approve_ack')}
      >
        {pending ? <p>{t(`review.confirm.body_${pending.to}`)}</p> : null}
        {pending?.to === 'approved' ? (
          <p className="notice warn">
            {t('review.confirm.as_you', { name: user.display_name || t('family.account.no_name') })} {pending.mode === 'real' ? t('review.confirm.real_checks') : t('review.confirm.sample_only')}
          </p>
        ) : null}
        <div className="field">
          <label htmlFor={noteId}>
            {t('review.confirm.note')} <span className="muted small">({t('common.optional')})</span>
          </label>
          <textarea id={noteId} rows={3} style={{ minHeight: 80 }} maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} />
          <p className="hint">{t('review.confirm.note_hint')}</p>
        </div>
      </ConfirmDialog>
    </div>
  );
}

function DraftForm({ onDone }) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const id = useId();

  async function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 2_000_000) {
      setMsg({ bad: true, text: t('review.draft.err_size') });
      return;
    }
    setText(await f.text());
  }

  async function submit(e) {
    e.preventDefault();
    const parsed = parseDraft(text);
    if (parsed.error) {
      setMsg({ bad: true, text: t(parsed.error, { field: parsed.field || '' }) });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const r = await api('/v1/review/releases', { method: 'POST', body: { document: parsed.doc } });
      setMsg({ bad: false, text: t('review.draft.added', { version: r.version }) });
      setText('');
      await onDone();
    } catch (err) {
      setMsg({ bad: true, text: t('review.draft.err_server', { msg: err.message || '' }) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="card">
      <summary className="btn ghost" style={{ paddingLeft: 0 }}>{t('review.draft.title')}</summary>
      <form onSubmit={submit} className="stack" style={{ marginTop: 8 }}>
        <p className="small" style={{ margin: 0 }}>{t('review.draft.lead')}</p>
        <div className="field">
          <label htmlFor={`${id}-f`}>{t('review.draft.file')}</label>
          <input id={`${id}-f`} type="file" accept="application/json,.json" onChange={onFile} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-t`}>{t('review.draft.paste')}</label>
          <textarea id={`${id}-t`} rows={6} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.85rem' }} />
        </div>
        <div role="status" aria-live="polite">
          {msg ? <p className={`notice ${msg.bad ? 'danger' : ''}`}>{msg.text}</p> : null}
        </div>
        <button type="submit" className="btn" disabled={busy || !text.trim()}>
          {busy ? t('common.loading') : t('review.draft.submit')}
        </button>
      </form>
    </details>
  );
}
