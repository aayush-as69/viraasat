'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { ErrorNotice, Loading } from '@/components/ui/Shell';
import Icon from '@/components/ui/Icon';
import GatheringList from '@/components/documents/GatheringList';
import InstitutionList from '@/components/documents/InstitutionList';
import ViewToggle from '@/components/documents/ViewToggle';
import DeviceSaver from '@/components/documents/DeviceSaver';
import { useGathering } from '@/components/documents/useGathering';
import '@/components/documents/documents.css';

let lastView = 'picture';
let lastGrouping = 'combined';

export default function DocumentsPage() {
  const { t, pick } = useI18n();
  const { state, online, evaluating } = useCase();
  const { gathering, error, loading, reload, data } = useGathering();
  const [view, setViewState] = useState(lastView);
  const [grouping, setGroupingState] = useState(lastGrouping);
  const [said, setSaid] = useState('');
  const setView = (v) => setViewState((lastView = v));
  const setGrouping = (v) => setGroupingState((lastGrouping = v));

  if (!state.facts) {
    return (
      <div className="narrow stack">
        <h1>{t('documents.title')}</h1>
        <p>{t('documents.empty_no_case')}</p>
        <div className="row">
          <Link className="btn primary" href="/start">
            {t('documents.empty_start')}
          </Link>
          <Link className="btn" href="/resume">
            {t('documents.empty_resume')}
          </Link>
        </div>
        <p className="small muted">{t('documents.vault_intro_short')}</p>
        <Link className="btn ghost" href="/documents/vault">
          <Icon name="lock" size={20} />
          {t('documents.open_vault')}
        </Link>
        <DeviceSaver />
      </div>
    );
  }

  const totals = gathering?.totals;
  return (
    <div className="narrow-wide stack documents-page">
      <DeviceSaver />
      <header className="stack">
        <h1>{t('documents.title')}</h1>
        <p className="muted">{t('documents.lead')}</p>
      </header>

      {gathering?.note ? (
        <div className="notice" role="note">
          <p style={{ margin: 0 }}>
            <strong>{pick(gathering.note)}</strong>
          </p>
          <p className="small" style={{ margin: '6px 0 0' }}>
            {t('documents.no_upload_path')}
          </p>
        </div>
      ) : null}

      {!online ? <div className="notice warn">{t('documents.offline_note')}</div> : null}
      <ErrorNotice error={error} onRetry={reload} />

      {totals ? (
        <section className="card doc-summary" aria-labelledby="doc-summary-h">
          <h2 id="doc-summary-h" className="sr-only">
            {t('documents.summary_label')}
          </h2>
          <p className="doc-total">
            {totals.required > 0 ? t('documents.total_progress', { prepared: totals.prepared, required: totals.required }) : t('documents.total_none_required')}
          </p>
          <p className="small muted" style={{ margin: 0 }}>
            {t('documents.total_explain')}
          </p>
          {gathering.claims.length ? (
            <ul className="list-plain doc-claim-totals small">
              {gathering.claims.map((c) => (
                <li key={c.asset_id}>
                  <span>{pick(c.title)}</span>
                  <span className="muted">
                    {c.required > 0 ? t('documents.claim_progress', { prepared: c.prepared, required: c.required }) : t('documents.claim_no_list')}
                    {c.has_pending_conditions ? ` · ${t('documents.maybe_badge')}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {data?.fetchedAt ? (
            <p className="small muted" style={{ margin: '8px 0 0' }}>
              {t('documents.checked_on', { date: state.plan?.evaluated_on || data.fetchedAt.slice(0, 10) })}
            </p>
          ) : null}
        </section>
      ) : null}

      <div className="doc-toolbar row">
        <ViewToggle
          label={t('documents.view_label')}
          value={view}
          onChange={setView}
          options={[
            { value: 'picture', label: t('documents.view_picture'), icon: 'check' },
            { value: 'text', label: t('documents.view_text'), icon: 'list' },
          ]}
        />
        <ViewToggle
          label={t('documents.grouping_label')}
          value={grouping}
          onChange={setGrouping}
          options={[
            { value: 'combined', label: t('documents.grouping_combined'), icon: 'document' },
            { value: 'institution', label: t('documents.grouping_institution'), icon: 'bank' },
          ]}
        />
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>
      {(loading || evaluating) && !gathering ? <Loading /> : null}
      {gathering && grouping === 'combined' ? (
        gathering.items.length ? (
          <GatheringList gathering={gathering} view={view} announce={setSaid} />
        ) : (
          <div className="notice">
            <p style={{ margin: 0 }}>{t('documents.no_items')}</p>
            <button type="button" className="btn" style={{ marginTop: 8 }} onClick={() => setGrouping('institution')}>
              {t('documents.see_by_institution')}
            </button>
          </div>
        )
      ) : null}
      {gathering && grouping === 'institution' ? <InstitutionList gathering={gathering} view={view} announce={setSaid} /> : null}

      <section className="card quiet stack" aria-labelledby="doc-next-h">
        <h2 id="doc-next-h">{t('documents.next_title')}</h2>
        <div className="row">
          <Link className="btn primary" href="/visit">
            <Icon name="print" size={20} />
            {t('documents.plan_visit')}
          </Link>
          <Link className="btn" href="/documents/vault">
            <Icon name="lock" size={20} />
            {t('documents.open_vault')}
          </Link>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          {t('documents.vault_intro_short')}
        </p>
      </section>
    </div>
  );
}
