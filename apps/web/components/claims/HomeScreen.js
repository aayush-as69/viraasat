'use client';
// /home: "What can I do today?" — the engine's ordering, explained; the family's inventory; gentle discovery prompts.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { formatDate, todayIso } from '@/lib/format';
import Icon, { CATEGORY_ICON } from '@/components/ui/Icon';
import { ErrorNotice, Loading, StatusBadge } from '@/components/ui/Shell';
import { useGathering } from './hooks';
import { addDays, familyReminders, groupToday } from './logic';
import { linkedLeadIds, setLeadStatus } from './asset-model';
import { DISCOVERY } from './categories';
import DiffSummary from './DiffSummary';
import { SampleWatermark, PlanStatusLine } from './PlanBits';
import './claims.css';

function actionHref(a) {
  if (a.kind === 'question' || a.kind === 'deadline') return `/claims/${encodeURIComponent(a.asset_id)}#questions`;
  if (a.kind === 'document') return '/documents';
  if (a.kind === 'lead') return `/assets/${encodeURIComponent(a.asset_id)}/edit`;
  return '/claims';
}

export default function HomeScreen() {
  const { t, pick, locale } = useI18n();
  const { state, dispatch } = useCase();
  const { data, error, loading, retry } = useGathering();
  const [savedRevision, setSavedRevision] = useState(null);
  const plan = state.plan;

  const titles = useMemo(() => {
    const m = {};
    for (const r of plan?.results || []) m[r.asset_id] = pick(r.title);
    for (const l of plan?.leads || []) m[l.asset_id] = pick(l.title);
    return m;
  }, [plan, pick]);

  if (!state.facts) {
    return (
      <div className="narrow stack">
        <h1>{t('claims.home.title')}</h1>
        <div className="card stack">
          <p>{t('claims.home.empty')}</p>
          <Link className="btn primary block" href="/start">
            {t('claims.home.empty_start')}
          </Link>
          <Link className="btn block" href="/sample">
            {t('claims.home.empty_sample')}
          </Link>
        </div>
        <Discovery />
      </div>
    );
  }

  const groups = groupToday(data?.today || []);
  const reminders = familyReminders(state.claims, state.reminders);
  const linked = linkedLeadIds(state.facts);
  const ruledOut = (state.facts.assets || []).filter((a) => a.lead_status === 'ruled_out');
  let n = 0;

  const markLead = (assetId, status) => {
    const facts = setLeadStatus(state.facts, assetId, status);
    dispatch({ type: 'CONFIRM_FACTS', facts, note: `lead ${assetId} → ${status}` });
    setSavedRevision((state.factsHistory.at(-1)?.revision || 0) + 1);
  };

  const reminderDone = (r) => {
    if (r.id.startsWith('claim:')) dispatch({ type: 'CLAIM_PATCH', assetId: r.assetId, patch: { followUp: { ...state.claims[r.assetId].followUp, done: true } } });
    else dispatch({ type: 'SLICE', slice: 'reminders', value: (prev) => (prev || []).map((x) => (x.id === r.id ? { ...x, done: true } : x)) });
  };
  const reminderSnooze = (r) => {
    const date = addDays(r.date < todayIso() ? todayIso() : r.date, 7);
    if (r.id.startsWith('claim:')) dispatch({ type: 'CLAIM_PATCH', assetId: r.assetId, patch: { followUp: { ...state.claims[r.assetId].followUp, date, snoozedFrom: r.date } } });
    else dispatch({ type: 'SLICE', slice: 'reminders', value: (prev) => (prev || []).map((x) => (x.id === r.id ? { ...x, date } : x)) });
  };

  return (
    <div className="narrow stack">
      <div className="page-head">
        <h1>{t('claims.home.title')}</h1>
      </div>
      <SampleWatermark plan={plan} />
      <PlanStatusLine />

      {plan?.headline?.length ? (
        <section className="card" aria-labelledby="headline-h">
          <h2 id="headline-h" className="sr-only">
            {t('claims.home.headline_h')}
          </h2>
          {plan.headline.map((h, i) => (
            <p key={i} style={i === plan.headline.length - 1 ? { margin: 0 } : undefined}>
              {pick(h)}
            </p>
          ))}
        </section>
      ) : null}

      {savedRevision ? <DiffSummary revision={savedRevision} onDone={() => setSavedRevision(null)} /> : null}

      <section aria-labelledby="today-h" className="stack">
        <h2 id="today-h" className="section-title">
          {t('claims.home.today_h')}
        </h2>
        {error ? <ErrorNotice error={error} onRetry={retry} /> : null}
        {loading && !data ? <Loading /> : null}
        {data && !groups.length ? <p className="muted">{t('claims.home.today_none')}</p> : null}
        {groups.map((g) => (
          <div key={g.tier} className="today-tier">
            <h3>{t(`claims.tier.${g.tier}`)}</h3>
            {g.actions.map((a) => {
              n += 1;
              const helps = a.assets?.length ? a.assets.map((id) => titles[id] || id).join(' · ') : a.asset_id ? titles[a.asset_id] : '';
              return (
                <div key={`${a.kind}-${a.key || a.asset_id}-${n}`} className="today-item">
                  <span className="today-num" aria-hidden="true">
                    {n}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{pick(a.label)}</strong>
                    {helps ? <span className="small muted" style={{ display: 'block' }}>{t('claims.home.for', { what: helps })}</span> : null}
                    {a.date ? <span className="small" style={{ display: 'block' }}>{t('claims.home.inst_date', { date: formatDate(a.date, locale) })}</span> : null}
                    <span className="why">
                      {t('claims.home.why_prefix')} {pick(a.why)}
                    </span>
                    <Link className="btn" href={actionHref(a)}>
                      {t(`claims.home.go.${a.kind}`)}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
        <details className="card quiet order-explainer">
          <summary>
            <strong>{t('claims.home.order_h')}</strong>
          </summary>
          <ol>
            <li>{t('claims.home.order_1')}</li>
            <li>{t('claims.home.order_2')}</li>
            <li>{t('claims.home.order_3')}</li>
          </ol>
          <p className="small" style={{ margin: '8px 0 0' }}>
            {t('claims.home.order_note')}
          </p>
        </details>
      </section>

      <section aria-labelledby="rem-h" className="stack">
        <h2 id="rem-h" className="section-title">
          {t('claims.home.reminders_h')}
        </h2>
        <p className="small muted">{t('claims.home.reminders_note')}</p>
        {!reminders.length ? <p className="small muted">{t('claims.home.reminders_none')}</p> : null}
        <ul className="list-plain">
          {reminders.map((r) => (
            <li key={r.id} className="card">
              <span className="badge">{t('claims.home.your_reminder')}</span>
              <p style={{ margin: '6px 0' }}>
                <strong>{formatDate(r.date, locale)}</strong>
                {r.assetId && titles[r.assetId] ? ` · ${titles[r.assetId]}` : ''}
                {r.label ? ` · ${r.label}` : ''}
              </p>
              {r.date < todayIso() ? <p className="small muted" style={{ margin: '0 0 6px' }}>{t('claims.home.reminder_passed')}</p> : null}
              <div className="row">
                <button type="button" className="btn" onClick={() => reminderDone(r)}>
                  {t('claims.home.reminder_done')}
                </button>
                <button type="button" className="btn ghost" onClick={() => reminderSnooze(r)}>
                  {t('claims.home.reminder_snooze')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="inv-h" className="stack">
        <div className="page-head">
          <h2 id="inv-h" className="section-title" style={{ margin: 0 }}>
            {t('claims.home.inventory_h')}
          </h2>
          <Link className="btn" href="/assets/new">
            <Icon name="plus" size={20} /> {t('claims.home.add')}
          </Link>
        </div>
        <ul className="list-plain">
          {(plan?.results || []).map((r) => {
            const asset = state.facts.assets.find((a) => a.id === r.asset_id);
            return (
              <li key={r.asset_id} className="card inventory-item">
                <Icon name={CATEGORY_ICON[r.category] || 'other'} size={26} />
                <div className="grow">
                  <strong>{pick(r.title)}</strong>
                  <div className="row" style={{ gap: 6, marginTop: 4 }}>
                    <StatusBadge status={r.status} />
                    <span className="badge">{t(asset?.lead_status === 'confirmed' ? 'claims.lead.confirmed' : 'claims.lead.known')}</span>
                  </div>
                  <div className="inventory-actions">
                    <Link className="btn" href={`/claims/${encodeURIComponent(r.asset_id)}`}>
                      {t('claims.home.open_claim')}
                    </Link>
                    <Link className="btn ghost" href={`/assets/${encodeURIComponent(r.asset_id)}/edit`}>
                      {t('common.edit')}
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
          {(plan?.leads || []).map((l) => {
            const asset = state.facts.assets.find((a) => a.id === l.asset_id);
            const linkedTo = asset?.linked_asset_id ? titles[asset.linked_asset_id] : null;
            return (
              <li key={l.asset_id} className="card inventory-item">
                <Icon name={CATEGORY_ICON[l.category] || 'other'} size={26} />
                <div className="grow">
                  <strong>{pick(l.title)}</strong>
                  {l.label ? <p className="small" style={{ margin: '2px 0' }}>“{l.label}”</p> : null}
                  <div className="row" style={{ gap: 6, marginTop: 4 }}>
                    <StatusBadge status="unconfirmed_lead" />
                    <span className="badge">{t('claims.lead.unresolved')}</span>
                  </div>
                  <p className="small muted" style={{ margin: '6px 0 0' }}>
                    {pick(l.note)}
                  </p>
                  {linkedTo && linked.has(l.asset_id) ? <p className="small" style={{ margin: '4px 0 0' }}>{t('claims.home.linked', { title: linkedTo })}</p> : null}
                  <div className="inventory-actions">
                    <Link className="btn" href={`/assets/${encodeURIComponent(l.asset_id)}/edit?confirm=1`}>
                      {t('claims.home.lead_confirm')}
                    </Link>
                    <button type="button" className="btn ghost" onClick={() => markLead(l.asset_id, 'ruled_out')}>
                      {t('claims.home.lead_rule_out')}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
          {ruledOut.map((a) => (
            <li key={a.id} className="card quiet inventory-item">
              <Icon name={CATEGORY_ICON[a.category] || 'other'} size={26} />
              <div className="grow">
                <strong>{a.label || t(`cat.${a.category}`)}</strong>
                <div className="row" style={{ gap: 6, marginTop: 4 }}>
                  <span className="badge">{t('claims.lead.ruled_out')}</span>
                </div>
                <div className="inventory-actions">
                  <button type="button" className="btn ghost" onClick={() => markLead(a.id, 'unresolved')}>
                    {t('claims.home.lead_undo')}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        {!plan ? <Loading /> : null}
      </section>

      <Discovery />

      <section className="card quiet stack" aria-labelledby="more-h">
        <h2 id="more-h" className="section-title">
          {t('claims.home.more_h')}
        </h2>
        <div className="row">
          <Link className="btn" href="/documents">
            <Icon name="document" size={20} /> {t('claims.home.more_docs')}
          </Link>
          <Link className="btn" href="/compare">
            <Icon name="compare" size={20} /> {t('claims.home.more_compare')}
          </Link>
          <Link className="btn" href="/claims">
            <Icon name="claims" size={20} /> {t('claims.home.more_claims')}
          </Link>
        </div>
      </section>
      <p className="small muted">{t('disclaimer.short')}</p>
    </div>
  );
}

function Discovery() {
  const { t } = useI18n();
  return (
    <section aria-labelledby="disc-h" className="stack">
      <h2 id="disc-h" className="section-title">
        {t('claims.disc.h')}
      </h2>
      <p className="small muted">{t('claims.disc.note')}</p>
      <div className="discovery">
        {DISCOVERY.map((d) => (
          <Link key={d.key} className="choice" href={`/assets/new?category=${d.category}`}>
            <Icon name={d.icon} size={24} />
            <span>
              <strong>{t(`claims.disc.${d.key}`)}</strong>
              <br />
              <span className="small muted">{t(`claims.disc.${d.key}_hint`)}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
