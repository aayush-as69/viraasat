'use client';
// All claims, filterable by how well Viraasat's policies cover them. On wide screens the first claim opens beside the list.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import ClaimList, { CoverageFilter } from '@/components/claims/ClaimList';
import ClaimDetail from '@/components/claims/ClaimDetail';
import { PlanStatusLine, SampleWatermark } from '@/components/claims/PlanBits';
import { claimRows, coverageCounts, filterByCoverage } from '@/components/claims/logic';
import { useWide } from '@/lib/use-wide';
import '@/components/claims/claims.css';

export default function ClaimsPage() {
  const { t, pick } = useI18n();
  const { state } = useCase();
  const wide = useWide();
  const [filter, setFilter] = useState('all');
  const [current, setCurrent] = useState(null);
  const rows = useMemo(() => claimRows(state.plan, state.claims, state.statuses), [state.plan, state.claims, state.statuses]);
  const shown = filterByCoverage(rows, filter);
  const counts = coverageCounts(rows);
  const selected = current && shown.some((r) => r.assetId === current) ? current : shown[0]?.assetId;

  if (!state.facts) {
    return (
      <div className="narrow stack">
        <h1>{t('claims.list.title')}</h1>
        <p>{t('claims.detail.no_facts')}</p>
        <Link className="btn primary" href="/start">
          {t('claims.home.empty_start')}
        </Link>
      </div>
    );
  }
  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t('claims.list.title')}</h1>
        <Link className="btn ghost" href="/assets/new">
          {t('claims.list.add')}
        </Link>
      </div>
      <PlanStatusLine />
      <SampleWatermark plan={state.plan} />
      <CoverageFilter value={filter} onChange={setFilter} counts={counts} />
      {state.plan?.leads?.length ? (
        <p className="small">
          {t('claims.list.leads', { n: state.plan.leads.length })}{' '}
          {state.plan.leads.map((l) => (
            <Link key={l.asset_id} href={`/claims/${encodeURIComponent(l.asset_id)}`} style={{ marginRight: 8 }}>
              {pick(l.title)}
            </Link>
          ))}
        </p>
      ) : null}
      <div className="claims-layout">
        <div className="claims-col-list">
          {shown.length ? <ClaimList rows={shown} currentId={wide ? selected : null} onSelect={wide ? setCurrent : undefined} /> : <p className="muted">{t('claims.list.none_in_filter')}</p>}
        </div>
        {selected && wide ? (
          <div>
            <ClaimDetail assetId={selected} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
