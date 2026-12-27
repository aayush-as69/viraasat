'use client';
// Check what Viraasat understood. Every point needs the person's decision before the plan is made.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { api } from '@/lib/api';
import Icon from '@/components/ui/Icon';
import { ErrorNotice } from '@/components/ui/Shell';
import { factText, personLabel } from '@/components/claims/FactValue';
import { confirmBody, excerptRange, groupByAsset, proposalKind, readiness, removedAssets, reviewPeople, segments, upsertAssetEdit } from '@/components/intake/review-logic';
import '@/components/intake/intake.css';

function Words({ text, spans, active }) {
  return segments(text, spans, active).map((s, i) =>
    s.mark ? (
      <mark key={i} className={`span-mark${s.active ? ' active' : ''}`}>
        {s.text}
      </mark>
    ) : (
      <span key={i}>{s.text}</span>
    ),
  );
}

function decisionLabel(d, p, facts, t, locale) {
  if (!d) return '';
  if (d.action === 'accept') return t('intake.review.decided.accept');
  if (d.action === 'reject') return t('intake.review.decided.reject');
  if (d.value?.state === 'unknown') return t('intake.review.decided.unknown');
  return t('intake.review.decided.choice', { value: factText(p.fact, d.value, facts, t, locale) });
}

export default function ReviewPage() {
  const { t, pick, locale } = useI18n();
  const { state, dispatch } = useCase();
  const router = useRouter();
  const intake = state.intake;
  const ex = intake.extraction;
  const [focus, setFocus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const review = { decisions: intake.decisions || {}, assetEdits: intake.assetEdits || [], peopleEdits: intake.peopleEdits || [], newAssets: intake.newAssets || [], deceasedId: intake.deceasedId };
  const ready = useMemo(() => (ex ? readiness(ex, review) : null), [ex, intake.decisions, intake.assetEdits, intake.deceasedId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ex) {
    return (
      <div className="narrow stack">
        <h1>{t('intake.review.title')}</h1>
        <p>{t('intake.review.nothing')}</p>
        <Link className="btn primary" href="/start">
          {t('intake.review.start')}
        </Link>
      </div>
    );
  }

  const text = intake.text || '';
  const people = reviewPeople(ex, review.peopleEdits, review.deceasedId);
  const ctx = { people };
  const { groups, orphans } = groupByAsset(ex);
  const removed = removedAssets(review.assetEdits);
  const allSpans = (ex.proposals || []).flatMap((p) => p.evidence || []);
  const decide = (pid, d) => dispatch({ type: 'INTAKE', patch: { decisions: { ...review.decisions, [pid]: d } } });
  const undo = (pid) => {
    const next = { ...review.decisions };
    delete next[pid];
    dispatch({ type: 'INTAKE', patch: { decisions: next } });
  };
  const assetEdit = (aid, patch) => dispatch({ type: 'INTAKE', patch: { assetEdits: upsertAssetEdit(review.assetEdits, aid, patch) } });

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      const revision = (state.factsHistory.at(-1)?.revision || 0) + 1;
      const r = await api('/v1/intake/confirm', { method: 'POST', body: confirmBody(text, ex, review, revision) });
      dispatch({ type: 'CONFIRM_FACTS', facts: r.facts, note: 'confirmed from description' });
      router.push('/home');
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <div className="iq-frame stack">
      <header className="stack" style={{ '--space': '6px' }}>
        <h1>{t('intake.review.title')}</h1>
        <p className="muted">{t('intake.review.lead')}</p>
      </header>

      <section aria-labelledby="words-h" className="stack" style={{ '--space': '6px' }}>
        <h2 id="words-h" className="section-title">
          {t('intake.review.your_words')}
        </h2>
        <p className="your-words" lang={ex.language === 'hi' ? 'hi' : undefined}>
          <Words text={text} spans={allSpans} active={focus ? (ex.proposals.find((p) => p.id === focus)?.evidence || []) : []} />
        </p>
        <p className="small muted">{t('intake.review.highlight_help')}</p>
      </section>

      {ready.missingDeceased ? (
        <fieldset className="card fieldset-plain stack">
          <legend>{t('intake.review.who_died')}</legend>
          {people
            .filter((p) => !p.is_app_user)
            .map((p) => (
              <label key={p.id} className="choice radio-card">
                <input type="radio" name="deceased" checked={review.deceasedId === p.id} onChange={() => dispatch({ type: 'INTAKE', patch: { deceasedId: p.id } })} />
                {personLabel(ctx, p.id, t)}
              </label>
            ))}
        </fieldset>
      ) : (
        <p className="small">
          {t('intake.review.deceased_is', { who: personLabel(ctx, review.deceasedId || ex.deceased_id, t) })}
        </p>
      )}

      {(ex.assets || []).map((a) => {
        const props = groups.get(a.id) || [];
        const isRemoved = removed.has(a.id);
        return (
          <section key={a.id} className={`acct${isRemoved ? ' removed' : ''}`} aria-labelledby={`acct-${a.id}`}>
            <div className="acct-head">
              <span className="iq-pict" aria-hidden="true">
                <Icon name={a.category} size={28} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 id={`acct-${a.id}`} className="acct-title">
                  {a.institution?.name || t('intake.review.unknown_institution')} · {t(`product.${a.product}`)}
                </h3>
                <p className="small muted" style={{ margin: 0 }}>
                  {a.lead_status === 'unresolved' ? t('intake.review.lead_note') : t(`cat.${a.category}`)}
                </p>
              </div>
            </div>
            {isRemoved ? (
              <div className="row acct-actions">
                <p className="small" style={{ margin: 0 }}>
                  {t('intake.review.removed')}
                </p>
                <button type="button" className="btn ghost" onClick={() => assetEdit(a.id, 'restore')}>
                  {t('intake.review.restore')}
                </button>
              </div>
            ) : (
              <>
                {props.map((p) => {
                  const kind = proposalKind(p);
                  const d = review.decisions[p.id];
                  const [s, e] = excerptRange(text, p.evidence);
                  return (
                    <article key={p.id} className={`prop k-${kind}${d ? ' decided' : ''}${focus === p.id ? ' focused' : ''}`} onFocus={() => setFocus(p.id)} onMouseEnter={() => setFocus(p.id)}>
                      <p className="small muted" style={{ margin: 0 }}>
                        {t(`intake.review.kind.${kind}`)} · {t(`fact.${p.fact}`)}
                      </p>
                      <p style={{ margin: '4px 0' }}>
                        <strong>{pick(p.interpretation)}</strong>
                      </p>
                      {e > s ? (
                        <blockquote className="prop-quote small">
                          <Words text={text.slice(s, e)} spans={(p.evidence || []).map((x) => ({ ...x, start: x.start - s, end: x.end - s }))} active={[]} />
                        </blockquote>
                      ) : null}
                      {d ? (
                        <div className="row">
                          <p className="decision-line" role="status">
                            {decisionLabel(d, p, ctx, t, locale)}
                          </p>
                          <button type="button" className="btn ghost small" onClick={() => undo(p.id)}>
                            {t('intake.review.change')}
                          </button>
                        </div>
                      ) : kind === 'contradiction' ? (
                        <div className="stack" style={{ '--space': '6px' }}>
                          <p className="small" style={{ margin: 0 }}>
                            {t('intake.review.choose_one')}
                          </p>
                          <div className="row prop-actions">
                            {(p.proposed.candidates || []).map((c, i) => (
                              <button key={i} type="button" className="btn" onClick={() => decide(p.id, { action: 'edit', value: c })}>
                                {factText(p.fact, c, ctx, t, locale)}
                              </button>
                            ))}
                            <button type="button" className="btn ghost" onClick={() => decide(p.id, { action: 'edit', value: { state: 'unknown' } })}>
                              {t('common.not_sure')}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="row prop-actions">
                          <button type="button" className="btn primary" onClick={() => decide(p.id, { action: 'accept' })}>
                            {kind === 'lead' ? t('intake.review.keep_lead') : kind === 'unknown' ? t('intake.review.accept_unknown') : t('intake.review.accept')}
                          </button>
                          {kind !== 'unknown' && kind !== 'lead' ? (
                            <button type="button" className="btn" onClick={() => decide(p.id, { action: 'edit', value: { state: 'unknown' } })}>
                              {t('common.not_sure')}
                            </button>
                          ) : null}
                          <button type="button" className="btn ghost" onClick={() => decide(p.id, { action: 'reject' })}>
                            {kind === 'lead' ? t('intake.review.drop_lead') : t('intake.review.reject')}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
                <div className="row acct-actions">
                  <button type="button" className="btn ghost" onClick={() => assetEdit(a.id, 'remove')}>
                    {t('intake.review.remove_account')}
                  </button>
                </div>
              </>
            )}
          </section>
        );
      })}

      {orphans.length || (ex.unassigned || []).length ? (
        <section className="card quiet stack">
          <h2 className="section-title">{t('intake.review.unassigned_h')}</h2>
          <p className="small">{t('intake.review.unassigned_body')}</p>
          <ul>
            {(ex.unassigned || []).map((u, i) => (
              <li key={i}>“{u.text}”</li>
            ))}
          </ul>
          <p className="small muted">{t('intake.review.add_later')}</p>
        </section>
      ) : null}

      <ErrorNotice error={error} />
      <div className="confirm-bar stack" style={{ '--space': '8px' }}>
        <p style={{ margin: 0 }} aria-live="polite">
          {t('intake.review.progress', { decided: ready.decided, total: ready.total })}
          {ready.missingDeceased ? ` · ${t('intake.review.need_deceased')}` : ''}
        </p>
        <button type="button" className="btn primary" disabled={!ready.ready || busy || ready.liveAssets === 0} onClick={confirm}>
          {busy ? t('intake.review.making_plan') : t('intake.review.confirm')}
        </button>
      </div>
    </div>
  );
}
