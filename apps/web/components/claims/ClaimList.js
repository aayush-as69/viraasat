'use client';
// Claim list with the coverage filter. One card per engine result: status, stage, next step and what blocks it.
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import Icon, { CATEGORY_ICON } from '@/components/ui/Icon';
import { StatusBadge } from '@/components/ui/Shell';

// Where the person was in the list, kept in memory only, so Back returns focus to the claim they opened.
const place = { lastAssetId: null };
export function rememberClaim(id) {
  place.lastAssetId = id;
}

export const FILTERS = ['all', 'reviewed', 'research_pending', 'tracking_only'];

export function CoverageFilter({ value, onChange, counts }) {
  const { t } = useI18n();
  return (
    <div className="filter-bar" role="group" aria-label={t('claims.filter.label')}>
      {FILTERS.map((f) => (
        <button key={f} type="button" aria-pressed={value === f} onClick={() => onChange(f)}>
          {t(`claims.filter.${f}`)} <span aria-hidden="true">({counts?.[f] ?? 0})</span>
          <span className="sr-only">{t('claims.filter.count', { n: counts?.[f] ?? 0 })}</span>
        </button>
      ))}
    </div>
  );
}

export function BlockerText({ blocker }) {
  const { t } = useI18n();
  switch (blocker.kind) {
    case 'missing_fact':
      return t('claims.block.missing_fact', { fact: t(`fact.${blocker.fact}`) });
    case 'conflict':
      return t('claims.block.conflict', { fact: t(`fact.${blocker.fact}`) });
    case 'documents':
      return t('claims.block.documents', { n: blocker.remaining });
    case 'policy_notice':
      return t(`claims.block.${blocker.code}`);
    case 'no_procedure':
      return t(`claims.block.no_procedure.${blocker.coverage || 'tracking_only'}`);
    default:
      return t(`claims.block.${blocker.kind}`);
  }
}

export default function ClaimList({ rows, currentId, onSelect, headingLevel = 2 }) {
  const { t, pick } = useI18n();
  const refs = useRef({});
  const H = `h${headingLevel + 1}`;

  useEffect(() => {
    const id = place.lastAssetId;
    if (id && refs.current[id] && !currentId) refs.current[id].focus({ preventScroll: false });
  }, [currentId]);

  if (!rows.length) return <p className="muted">{t('claims.list.none_in_filter')}</p>;
  return (
    <ul className="list-plain claim-list">
      {rows.map((r) => {
        const first = r.blockers[0];
        return (
          <li key={r.assetId}>
            <Link
              href={`/claims/${encodeURIComponent(r.assetId)}`}
              className="claim-card"
              aria-current={currentId === r.assetId ? 'true' : undefined}
              ref={(el) => {
                refs.current[r.assetId] = el;
              }}
              onClick={(e) => {
                rememberClaim(r.assetId);
                if (onSelect) {
                  e.preventDefault();
                  onSelect(r.assetId);
                }
              }}
            >
              <H className="row" style={{ gap: 8, flexWrap: 'nowrap', alignItems: 'flex-start', fontSize: '1.02rem', margin: '0 0 6px' }}>
                <Icon name={CATEGORY_ICON[r.category] || 'other'} size={22} />
                <span>{pick(r.title)}</span>
              </H>
              <div className="meta">
                <StatusBadge status={r.status} />
                <span className="badge">{t(`claims.stage.${r.stage}`)}</span>
                {r.sample ? <span className="badge sample">{t('claims.ev.sample')}</span> : null}
              </div>
              <p className="small next">
                <span className="muted">{t('claims.list.next')}</span> {pick(r.nextAction)}
              </p>
              {first ? (
                <p className="blocked">
                  <span aria-hidden="true">⚑ </span>
                  {t('claims.list.blocked')} <BlockerText blocker={first} />
                  {r.blockers.length > 1 ? ` ${t('claims.list.and_more', { n: r.blockers.length - 1 })}` : ''}
                </p>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
