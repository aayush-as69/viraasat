'use client';
// What-if: change a few facts on a disposable copy and see the plan side by side with the real one.
// Nothing here is saved, dispatched to the case or sent anywhere except the plan comparison call.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { api } from '@/lib/api';
import { parseRupeesToPaise } from '@/lib/format';
import { StatusBadge } from '@/components/ui/Shell';
import { personLabel } from './FactValue';

const FACTS = ['nomination', 'holding', 'will', 'amount', 'dispute', 'surviving_holders'];

function valueFor(fact, choice, facts) {
  if (fact === 'nomination') {
    if (choice === 'absent') return { state: 'absent' };
    if (choice === 'unknown') return { state: 'unknown' };
    return { state: 'present', value: { nominees: [{ person_id: choice }] } };
  }
  if (fact === 'surviving_holders') {
    if (choice === 'absent') return { state: 'absent' };
    if (choice === 'unknown') return { state: 'unknown' };
    return { state: 'present', value: [choice] };
  }
  if (fact === 'holding') return choice === 'unknown' ? { state: 'unknown' } : { state: 'present', value: choice };
  if (fact === 'will' || fact === 'dispute') return choice === 'unknown' ? { state: 'unknown' } : choice === 'yes' ? { state: 'present', value: true } : { state: 'absent' };
  if (fact === 'amount') {
    const paise = parseRupeesToPaise(choice);
    return paise == null ? null : { state: 'present', value: { kind: 'exact', paise } };
  }
  return null;
}

export default function WhatIf({ initialAsset }) {
  const { t, pick } = useI18n();
  const { state } = useCase();
  const facts = state.facts;
  const results = state.plan?.results || [];
  const [assetId, setAssetId] = useState(initialAsset && results.some((r) => r.asset_id === initialAsset) ? initialAsset : results[0]?.asset_id || '');
  const [fact, setFact] = useState('nomination');
  const [choice, setChoice] = useState('absent');
  const [changes, setChanges] = useState([]);
  const [out, setOut] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const living = useMemo(() => (facts?.people || []).filter((p) => !p.is_deceased), [facts]);
  const personName = (p) => personLabel(facts, p.id, t);
  const missingName = (f) => (f.startsWith('details.') ? f.slice(8).replace(/_/g, ' ') : t(`fact.${f}`));
  const titleOf = (id) => pick(results.find((r) => r.asset_id === id)?.title) || id;

  if (!facts || !results.length) {
    return (
      <div className="card stack">
        <p>{t('whatif.empty')}</p>
        <Link className="btn primary" href="/start">{t('whatif.start')}</Link>
      </div>
    );
  }

  const choices = () => {
    if (fact === 'nomination' || fact === 'surviving_holders')
      return [['absent', t(fact === 'nomination' ? 'claims.fv.no_nominee' : 'whatif.none')], ['unknown', t('assets.tri.unknown')], ...living.map((p) => [p.id, personName(p)])];
    if (fact === 'holding') return [['sole', t('claims.fv.holding.sole')], ['joint', t('claims.fv.holding.joint')], ['unknown', t('assets.tri.unknown')]];
    return [['yes', t('common.yes')], ['no', t('common.no')], ['unknown', t('assets.tri.unknown')]];
  };

  const add = () => {
    setErr('');
    const value = valueFor(fact, choice, facts);
    if (!value) return setErr(t('whatif.bad_amount'));
    const label = fact === 'amount' ? choice : choices().find(([k]) => k === choice)?.[1] || choice;
    setChanges((c) => [...c.filter((x) => !(x.asset_id === assetId && x.fact === fact)), { asset_id: assetId, fact, value, label }].slice(0, 20));
    setOut(null);
  };

  const run = async () => {
    setBusy(true);
    setErr('');
    try {
      const body = { facts, changes: changes.map(({ asset_id, fact: f, value }) => ({ asset_id, fact: f, value })), release_id: state.releaseId || state.plan?.policy?.release_id };
      setOut(await api('/v1/plans/compare', { method: 'POST', body }));
    } catch (e) {
      setErr(t('whatif.failed'));
    } finally {
      setBusy(false);
    }
  };

  const changed = out ? out.diff.changes.map((c) => c.asset_id) : [];
  const real = out ? Object.fromEntries(out.real.results.map((r) => [r.asset_id, r])) : {};
  const hypo = out ? Object.fromEntries(out.hypothetical.results.map((r) => [r.asset_id, r])) : {};

  return (
    <div className="stack">
      <div className="notice warn" role="note">
        <strong>{t('whatif.label')}</strong> {t('whatif.note')}
      </div>
      <section className="card stack" aria-labelledby="wi-build">
        <h2 id="wi-build">{t('whatif.build_h')}</h2>
        <label>
          {t('whatif.asset')}
          <select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
            {results.map((r) => (
              <option key={r.asset_id} value={r.asset_id}>{pick(r.title)}</option>
            ))}
          </select>
        </label>
        <label>
          {t('whatif.fact')}
          <select value={fact} onChange={(e) => { setFact(e.target.value); setChoice(e.target.value === 'amount' ? '' : e.target.value === 'holding' ? 'sole' : e.target.value === 'nomination' || e.target.value === 'surviving_holders' ? 'absent' : 'yes'); }}>
            {FACTS.map((f) => (
              <option key={f} value={f}>{t(`fact.${f}`)}</option>
            ))}
          </select>
        </label>
        {fact === 'amount' ? (
          <label>
            {t('whatif.amount')}
            <input inputMode="decimal" value={choice} onChange={(e) => setChoice(e.target.value)} placeholder={t('whatif.amount_hint')} />
          </label>
        ) : (
          <label>
            {t('whatif.value')}
            <select value={choice} onChange={(e) => setChoice(e.target.value)}>
              {choices().map(([k, l]) => (
                <option key={k} value={k}>{l}</option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className="btn" onClick={add}>{t('whatif.add')}</button>
        {changes.length ? (
          <ul className="cond-list" aria-label={t('whatif.changes_h')}>
            {changes.map((c, i) => (
              <li key={i}>
                <strong>{titleOf(c.asset_id)}</strong> · {t(`fact.${c.fact}`)}: {c.label}{' '}
                <button type="button" className="btn ghost small" onClick={() => { setChanges((x) => x.filter((_, j) => j !== i)); setOut(null); }}>
                  {t('whatif.remove')}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">{t('whatif.no_changes')}</p>
        )}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn primary" disabled={!changes.length || busy} onClick={run}>{busy ? t('whatif.running') : t('whatif.run')}</button>
          {changes.length ? <button type="button" className="btn ghost" onClick={() => { setChanges([]); setOut(null); }}>{t('whatif.discard')}</button> : null}
        </div>
        {err ? <p className="notice error" role="alert">{err}</p> : null}
      </section>

      {out ? (
        <section className="stack" aria-labelledby="wi-result" aria-live="polite">
          <h2 id="wi-result">{t('whatif.result_h')}</h2>
          {out.diff.identical || !changed.length ? <p className="notice info">{t('whatif.no_difference')}</p> : null}
          {changed.map((aid) => {
            const d = out.diff.changes.find((c) => c.asset_id === aid);
            const r = real[aid];
            const h = hypo[aid];
            return (
              <article key={aid} className="card stack">
                <h3>{titleOf(aid)}</h3>
                <div className="whatif-grid">
                  <div className="whatif-col">
                    <p className="small muted">{t('whatif.your_plan')}</p>
                    {r ? <StatusBadge status={r.status} /> : null}
                    <p>{pick(r?.next_action)}</p>
                    {r?.missing_conditions?.length ? <p className="small">{t('whatif.still_needed', { list: r.missing_conditions.map(missingName).join(', ') })}</p> : null}
                  </div>
                  <div className="whatif-col hypo">
                    <p className="small muted">{t('whatif.if_changed')}</p>
                    {h ? <StatusBadge status={h.status} /> : null}
                    <p>{pick(h?.next_action)}</p>
                    {h?.missing_conditions?.length ? <p className="small">{t('whatif.still_needed', { list: h.missing_conditions.map(missingName).join(', ') })}</p> : null}
                  </div>
                </div>
                {d?.documents_added?.length ? <p className="small">{t('whatif.docs_added', { n: d.documents_added.length })}</p> : null}
                {d?.documents_removed?.length ? <p className="small">{t('whatif.docs_removed', { n: d.documents_removed.length })}</p> : null}
              </article>
            );
          })}
          <p className="small muted">{t('whatif.nothing_saved')}</p>
        </section>
      ) : null}
    </div>
  );
}
