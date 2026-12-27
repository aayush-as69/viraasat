'use client';
// One claim's work area. The first screen shows the next action and what blocks it; everything below is detail.
import { useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { formatDate, formatPaiseWithWords } from '@/lib/format';
import Icon, { CATEGORY_ICON } from '@/components/ui/Icon';
import { StatusBadge } from '@/components/ui/Shell';
import { SourceList, useEvidence } from '@/components/evidence/EvidenceDrawer';
import AskPanel from '@/components/ask/AskPanel';
import { useApiCategories, useClaim } from './hooks';
import { blockersFor, checklistSummary, describeCondition, detailText, POLICY_NOTICE_CODES, uniqueConditions } from './logic';
import { setLeadStatus } from './asset-model';
import { BlockerText } from './ClaimList';
import { factText, personLabel } from './FactValue';
import { SampleWatermark } from './PlanBits';
import ClaimTracker from './ClaimTracker';
import ManualTracker from './ManualTracker';

function CopyButton({ text }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      setDone(false);
    }
  };
  return (
    <button type="button" className="btn" onClick={copy} aria-live="polite">
      {done ? t('common.copied') : t('common.copy')}
    </button>
  );
}

const GROUP_TYPE_KEY = { all_of: 'all_of', any_one_of: 'any_one_of', alternative_sets: 'alternative_sets', optional: 'optional', conditional: 'conditional' };

export default function ClaimDetail({ assetId }) {
  const { t, pick, locale } = useI18n();
  const { state, dispatch } = useCase();
  const { result, lead, asset, claim } = useClaim(assetId);
  const plan = state.plan;
  const releaseId = plan?.policy?.release_id || state.releaseId;
  const ev = useEvidence(releaseId);
  const apiCats = useApiCategories();
  const catInfo = (apiCats?.categories || []).find((c) => c.id === (result?.category || asset?.category)) || null;

  if (!state.facts) {
    return (
      <div className="card stack">
        <p>{t('claims.detail.no_facts')}</p>
        <Link className="btn primary" href="/start">
          {t('claims.home.empty_start')}
        </Link>
      </div>
    );
  }
  if (!result && !lead) {
    if (!plan) return <p className="muted" role="status">{t('common.loading')}</p>;
    return (
      <div className="card stack">
        <h1>{t('claims.detail.not_found')}</h1>
        <p>{asset?.lead_status === 'ruled_out' ? t('claims.detail.ruled_out') : t('claims.detail.not_found_body')}</p>
        <Link className="btn" href="/claims">
          {t('claims.detail.back_to_list')}
        </Link>
      </div>
    );
  }

  if (lead && !result) return <LeadDetail lead={lead} asset={asset} onStatus={(s) => dispatch({ type: 'CONFIRM_FACTS', facts: setLeadStatus(state.facts, assetId, s), note: `lead ${assetId} → ${s}` })} />;

  const sourceById = Object.fromEntries((result.sources || []).map((s) => [s.id, s]));
  const openCitation = (cid, why) => sourceById[cid] && ev.open(sourceById[cid], why);
  const blockers = blockersFor(result, state.statuses);
  const summary = checklistSummary(result.checklist, state.statuses);
  const tracking = ['tracking_only', 'research_pending'].includes(result.coverage) || result.category === 'other';
  const whyGeneral = { en: '', hi: '', 'hi-Latn': '', ...(result.reason || {}) };

  return (
    <article className="stack" aria-labelledby="claim-title">
      <header className="stack" style={{ '--space': '8px' }}>
        <p className="kicker">
          <Icon name={CATEGORY_ICON[result.category] || 'other'} size={18} /> {t(`cat.${result.category}`)}
        </p>
        <h1 id="claim-title">{pick(result.title)}</h1>
        <div className="row" style={{ gap: 6 }}>
          <StatusBadge status={result.status} />
          <span className="badge">{t(`coverage.${result.coverage}`)}</span>
          <span className="badge">{t('claims.stage_label')}: {t(`claims.stage.${claim.stage || 'preparing'}`)}</span>
        </div>
      </header>
      <SampleWatermark plan={plan} />

      {/* First screen: next action and what blocks it */}
      <section className="card next-card" aria-labelledby="next-h">
        <h2 id="next-h" className="kicker">
          {t('claims.detail.next_h')}
        </h2>
        <p className="next-text">{pick(result.next_action)}</p>
        {result.claimant?.person_id ? (
          <p className="small" style={{ margin: '0 0 6px' }}>
            {t('claims.detail.claimant', { who: personLabel(state.facts, result.claimant.person_id, t), role: t(`claims.opt.role.${result.claimant.kind}`) })}
          </p>
        ) : null}
        {blockers.length ? (
          <>
            <h3 className="small" style={{ margin: '10px 0 0', fontFamily: 'var(--font-sans)' }}>
              {t('claims.detail.blocking_h')}
            </h3>
            <ul className="blockers">
              {blockers.map((b, i) => (
                <li key={i}>
                  <BlockerText blocker={b} />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="small muted" style={{ margin: 0 }}>
            {t('claims.detail.nothing_blocking')}
          </p>
        )}
        <div className="row" style={{ marginTop: 12 }}>
          {result.questions_for_family?.length ? (
            <a className="btn primary" href="#questions">
              {t('claims.detail.answer_questions')}
            </a>
          ) : result.checklist?.length ? (
            <Link className="btn primary" href="/documents">
              {t('claims.detail.gather_docs')}
            </Link>
          ) : null}
          <Link className="btn" href={`/assets/${encodeURIComponent(assetId)}/edit`}>
            {t('claims.detail.edit_facts')}
          </Link>
        </div>
      </section>

      {/* Safety notices */}
      {result.handoff ? (
        <section className="notice warn" role="note" aria-labelledby="handoff-h">
          <h2 id="handoff-h" style={{ fontSize: '1.05rem' }}>
            {t('claims.handoff.h')}
          </h2>
          <p>{t('claims.handoff.body')}</p>
          <p className="small" style={{ margin: 0 }}>
            {t('claims.handoff.note')}
          </p>
        </section>
      ) : null}
      {result.reason_code === 'policy_not_approved' || result.missing_approval ? (
        <section className="notice warn" role="note" aria-labelledby="approval-h">
          <h2 id="approval-h" style={{ fontSize: '1.05rem' }}>
            {t('claims.approval.h')}
          </h2>
          <p>{t('claims.approval.body')}</p>
          {result.missing_approval?.institution_research ? (
            <p className="small">{t('claims.approval.research', { state: t(`claims.approval.research_state.${result.missing_approval.institution_research}`) })}</p>
          ) : null}
          {result.questions_for_institution?.[0] ? (
            <div className="card" style={{ color: 'var(--ink)' }}>
              <p className="kicker">{t('claims.approval.safe_q')}</p>
              <p style={{ margin: '0 0 8px' }}>{pick(result.questions_for_institution[0].text)}</p>
              <CopyButton text={pick(result.questions_for_institution[0].text)} />
            </div>
          ) : null}
        </section>
      ) : null}
      {POLICY_NOTICE_CODES.includes(result.reason_code) || plan?.policy?.usable === false ? (
        <section className="notice warn" role="note">
          <h2 style={{ fontSize: '1.05rem' }}>{t('claims.stale.h')}</h2>
          <p style={{ margin: 0 }}>
            {t(`claims.block.${POLICY_NOTICE_CODES.includes(result.reason_code) ? result.reason_code : plan.policy.unusable_reason || 'policy_stale'}`)}{' '}
            {t('claims.stale.dated', { date: formatDate(result.evaluated_on, locale) })}
          </p>
        </section>
      ) : null}

      <section className="card" aria-labelledby="reason-h">
        <h2 id="reason-h" className="section-title">
          {t('claims.detail.reason_h')}
        </h2>
        <p>{pick(result.reason)}</p>
        {result.matched_conditions?.length || result.missing_conditions?.length ? (
          <div className="grid-2" style={{ gridTemplateColumns: '1fr' }}>
            {result.matched_conditions?.length ? (
              <div>
                <h3 className="small">{t('claims.detail.matched_h')}</h3>
                <ul className="cond-list">
                  {uniqueConditions(result.matched_conditions).map((c, i) => {
                    const d = describeCondition(c, asset);
                    if (d.kind === 'detail') {
                      const dt = detailText(catInfo?.details?.[d.detail], asset?.details?.[d.detail], t, pick);
                      return (
                        <li key={i}>
                          <strong>{dt.label || d.detail}:</strong> {dt.value}
                        </li>
                      );
                    }
                    if (d.kind === 'fact') {
                      return (
                        <li key={i}>
                          <strong>{t(`fact.${d.fact}`)}:</strong> {factText(d.fact, asset?.[d.fact], state.facts, t, locale)}
                        </li>
                      );
                    }
                    return <li key={i}>{t(d.key)}</li>;
                  })}
                </ul>
              </div>
            ) : null}
            {result.missing_conditions?.length ? (
              <div>
                <h3 className="small">{t('claims.detail.missing_h')}</h3>
                <ul className="cond-list">
                  {result.missing_conditions.map((f) => {
                    if (f.startsWith('details.')) {
                      const k = f.slice(8);
                      const dt = detailText(catInfo?.details?.[k], asset?.details?.[k], t, pick);
                      return (
                        <li key={f}>
                          <strong>{dt.label || k}:</strong> {dt.value}
                        </li>
                      );
                    }
                    return (
                      <li key={f}>
                        <strong>{t(`fact.${f}`)}:</strong> {factText(f, asset?.[f], state.facts, t, locale)}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
        {result.conflicts?.length ? (
          <div className="notice warn" style={{ marginTop: 10 }}>
            <p style={{ margin: 0 }}>{t('claims.detail.conflicts', { list: result.conflicts.map((c) => t(`fact.${c.fact}`)).join(', ') })}</p>
          </div>
        ) : null}
        {result.sources?.length ? (
          <button type="button" className="btn ghost evidence-inline" onClick={() => ev.open(result.sources[0], whyGeneral)} aria-haspopup="dialog">
            <Icon name="sources" size={18} /> {t('claims.detail.see_source')}
          </button>
        ) : null}
      </section>

      {result.questions_for_family?.length || result.questions_for_institution?.length ? (
        <section className="card" id="questions" aria-labelledby="q-h" tabIndex={-1}>
          <h2 id="q-h" className="section-title">
            {t('claims.detail.questions_h')}
          </h2>
          {result.questions_for_family?.length ? (
            <>
              <h3 className="small">{t('claims.detail.q_family')}</h3>
              <ul className="list-plain q-list">
                {result.questions_for_family.map((q, i) => (
                  <li key={i}>
                    <span className="q-text">{pick(q.text)}</span>
                    <Link className="btn" href={`/assets/${encodeURIComponent(assetId)}/edit#field-${q.fact}`}>
                      {t('claims.detail.answer')}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {result.questions_for_institution?.length ? (
            <>
              <h3 className="small" style={{ marginTop: 12 }}>
                {t('claims.detail.q_inst')}
              </h3>
              <ul className="list-plain q-list">
                {result.questions_for_institution.map((q, i) => (
                  <li key={i}>
                    <span className="q-text">{pick(q.text)}</span>
                    <CopyButton text={pick(q.text)} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}

      {result.alternatives?.length ? (
        <section className="card" aria-labelledby="alt-h">
          <h2 id="alt-h" className="section-title">
            {t('claims.detail.alternatives_h')}
          </h2>
          <ul className="cond-list">
            {result.alternatives.map((a, i) => (
              <li key={i}>{pick(a)}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {result.checklist?.length ? (
        <section className="card stack" aria-labelledby="chk-h">
          <h2 id="chk-h" className="section-title">
            {t('claims.detail.checklist_h')}
          </h2>
          <p className="progress-text" role="status">
            {t('claims.detail.checklist_progress', { done: summary.preparedGroups, total: summary.requiredGroups })}
          </p>
          <p className="small muted">{t('claims.detail.checklist_note')}</p>
          <ul className="list-plain">
            {result.checklist
              .filter((g) => g.state !== 'not_needed')
              .map((g) => (
                <li key={g.group_id}>
                  <p className="small" style={{ margin: '0 0 2px' }}>
                    <span className="badge">{t(`claims.group.${GROUP_TYPE_KEY[g.type] || 'all_of'}`)}</span>{' '}
                    {g.state === 'may_be_needed' ? <span className="badge warn">{t('claims.group.may_be_needed')}</span> : null}
                    {g.label ? ` ${pick(g.label)}` : ''}
                  </p>
                  <ul className="cond-list">
                    {g.sets.map((set, si) =>
                      set.map((it) => {
                        const have = ['have_paper', 'attached', 'checked'].includes(state.statuses[it.key]?.state);
                        return (
                          <li key={`${si}-${it.key}`}>
                            {have ? <span aria-hidden="true">✓ </span> : null}
                            {pick(it.name)}
                            <span className="small muted">
                              {' '}
                              · {t(`claims.docform.${it.form}`)} · {personLabel(state.facts, it.concerns_person, t)}
                            </span>
                            {have ? <span className="sr-only"> {t('claims.detail.prepared')}</span> : null}
                          </li>
                        );
                      }),
                    )}
                  </ul>
                </li>
              ))}
          </ul>
          <Link className="btn" href="/documents">
            <Icon name="document" size={20} /> {t('claims.detail.open_documents')}
          </Link>
        </section>
      ) : null}

      {result.forms?.length ? (
        <section className="card" aria-labelledby="forms-h">
          <h2 id="forms-h" className="section-title">
            {t('claims.detail.forms_h')}
          </h2>
          <ul className="list-plain q-list">
            {result.forms.map((f) => (
              <li key={f.form_id}>
                <span className="q-text">
                  <strong>{pick(f.name)}</strong>
                  {f.version ? <span className="small muted"> · {t('claims.detail.form_version', { v: f.version })}</span> : null}
                  {!f.url ? <span className="small muted" style={{ display: 'block' }}>{t('claims.detail.form_no_link')}</span> : null}
                </span>
                <span className="row" style={{ gap: 6 }}>
                  {f.url ? (
                    <a className="btn" href={f.url} target="_blank" rel="noopener noreferrer">
                      {t('claims.detail.form_open')}
                    </a>
                  ) : null}
                  {f.citations?.[0] && sourceById[f.citations[0]] ? (
                    <button type="button" className="btn ghost evidence-inline" onClick={() => openCitation(f.citations[0], { en: t('claims.detail.why_form') })} aria-haspopup="dialog">
                      {t('claims.ev.see_source')}
                    </button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {result.figures?.length ? (
        <section className="card" aria-labelledby="fig-h">
          <h2 id="fig-h" className="section-title">
            {t('claims.detail.figures_h')}
          </h2>
          {result.figures.map((f) => (
            <div key={f.figure_id} className="figure-row">
              <span>
                {pick(f.label)}
                <span className="small muted" style={{ display: 'block' }}>
                  {t(`claims.figkind.${f.kind}`)}
                </span>
              </span>
              <span style={{ textAlign: 'right' }}>
                <strong>{f.paise != null ? formatPaiseWithWords(f.paise, locale) : t('claims.money.unknown')}</strong>
                {f.citations?.[0] && sourceById[f.citations[0]] ? (
                  <button type="button" className="btn ghost evidence-inline" style={{ display: 'flex', marginLeft: 'auto' }} onClick={() => openCitation(f.citations[0], { en: t('claims.detail.why_figure') })} aria-haspopup="dialog">
                    {t('claims.ev.see_source')}
                  </button>
                ) : null}
              </span>
            </div>
          ))}
          <p className="small muted" style={{ margin: '8px 0 0' }}>
            {t('claims.detail.figures_note')}
          </p>
        </section>
      ) : null}

      <section className="card" aria-labelledby="src-h">
        <h2 id="src-h" className="section-title">
          {t('common.sources')}
        </h2>
        <SourceList sources={result.sources} releaseId={releaseId} why={result.reason} />
        <p className="small muted" style={{ margin: '8px 0 0' }}>
          {t('claims.detail.version', { release: plan?.policy?.release_id, version: plan?.policy?.version, date: formatDate(result.evaluated_on, locale) })}
        </p>
      </section>

      {tracking ? <ManualTracker assetId={assetId} emphasise /> : null}
      <ClaimTracker assetId={assetId} result={result} />
      {!tracking ? <ManualTracker assetId={assetId} /> : null}

      <section className="card quiet" aria-labelledby="tools-h">
        <h2 id="tools-h" className="section-title">
          {t('claims.detail.tools_h')}
        </h2>
        <div className="row">
          <Link className="btn" href={`/compare?asset=${encodeURIComponent(assetId)}`}>
            <Icon name="compare" size={20} /> {t('claims.detail.whatif')}
          </Link>
          <Link className="btn" href="/visit">
            <Icon name="print" size={20} /> {t('claims.detail.visit')}
          </Link>
          <Link className="btn" href="/letters">
            <Icon name="letter" size={20} /> {t('claims.detail.letter')}
          </Link>
        </div>
      </section>

      <AskPanel assetId={assetId} />
      {ev.drawer}
    </article>
  );
}

function LeadDetail({ lead, asset, onStatus }) {
  const { t, pick } = useI18n();
  return (
    <article className="stack" aria-labelledby="lead-title">
      <p className="kicker">{t(`cat.${lead.category}`)}</p>
      <h1 id="lead-title">{pick(lead.title)}</h1>
      <div className="row" style={{ gap: 6 }}>
        <StatusBadge status="unconfirmed_lead" />
        <span className="badge">{t('claims.lead.unresolved')}</span>
      </div>
      <section className="card next-card">
        <h2 className="kicker">{t('claims.detail.next_h')}</h2>
        <p className="next-text">{pick(lead.next_action)}</p>
        {lead.label ? <p className="small">“{lead.label}”</p> : null}
        <p className="small muted">{pick(lead.note)}</p>
        <div className="row">
          <Link className="btn primary" href={`/assets/${encodeURIComponent(lead.asset_id)}/edit?confirm=1`}>
            {t('claims.home.lead_confirm')}
          </Link>
          <button type="button" className="btn" onClick={() => onStatus('ruled_out')}>
            {t('claims.home.lead_rule_out')}
          </button>
        </div>
      </section>
      {lead.questions_for_institution?.length || lead.questions?.length ? (
        <section className="card">
          <h2 className="section-title">{t('claims.detail.q_inst')}</h2>
          <ul className="cond-list">
            {(lead.questions_for_institution || lead.questions).map((q, i) => (
              <li key={i}>{pick(q.text || q)}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <ManualTracker assetId={lead.asset_id} emphasise={asset?.category === 'other'} />
    </article>
  );
}
