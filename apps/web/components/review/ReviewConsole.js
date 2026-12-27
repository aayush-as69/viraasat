'use client';
// Separately protected reviewer console. Editors draft and submit; a different reviewer approves.
// Reviewers work with synthetic cases only and never open family files.
import Link from 'next/link';
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { Loading } from '@/components/ui/Shell';
import AuthForms from '@/components/family/AuthForms';
import { useAccount } from '@/components/family/useAccount';
import QueuePanel from './QueuePanel';
import ReleasesPanel from './ReleasesPanel';
import SourceTools from './SourceTools';
import SyntheticPanel from './SyntheticPanel';
import './review.css';

const TABS = ['releases', 'queue', 'synthetic', 'sources'];

export default function ReviewConsole() {
  const { t } = useI18n();
  const { user, loading, refresh } = useAccount();
  const [tab, setTab] = useState('releases');
  const [releases, setReleases] = useState(null);

  if (loading) return <div className="narrow"><Loading /></div>;
  if (!user) {
    return (
      <div className="narrow stack">
        <h1>{t('review.title')}</h1>
        <p className="notice warn" role="alert">{t('review.denied.signin')}</p>
        <AuthForms onDone={refresh} />
      </div>
    );
  }
  if (!user.is_policy_editor && !user.is_policy_reviewer) {
    return (
      <div className="narrow stack">
        <h1>{t('review.title')}</h1>
        <div className="notice danger" role="alert">
          <p style={{ margin: 0 }}><strong>{t('review.denied.title')}</strong></p>
          <p style={{ margin: '6px 0 0' }}>{t('review.denied.body')}</p>
        </div>
        <Link className="btn" href="/">{t('review.denied.back')}</Link>
      </div>
    );
  }

  const roles = [user.is_policy_editor ? t('review.role.editor') : null, user.is_policy_reviewer ? t('review.role.reviewer') : null].filter(Boolean).join(' · ');

  return (
    <div className="stack">
      <div className="rv-head">
        <h1 style={{ margin: 0 }}>{t('review.title')}</h1>
        <span className="badge info">{t('review.signed_in', { name: user.display_name || t('family.account.no_name'), roles })}</span>
      </div>
      <div className="notice warn">
        <ul style={{ margin: 0, paddingLeft: '1.2em' }}>
          <li>{t('review.rule.self')}</li>
          <li>{t('review.rule.separate')}</li>
          <li>{t('review.rule.agents')}</li>
          <li>{t('review.rule.synthetic')}</li>
        </ul>
      </div>
      <div className="v-tabs" role="tablist" aria-label={t('review.tabs')}>
        {TABS.map((k) => (
          <button key={k} type="button" role="tab" id={`rv-tab-${k}`} aria-controls={`rv-panel-${k}`} aria-selected={tab === k} onClick={() => setTab(k)}>
            {t(`review.tab.${k}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`rv-panel-${tab}`} aria-labelledby={`rv-tab-${tab}`}>
        {tab === 'releases' ? <ReleasesPanel user={user} onLoaded={setReleases} /> : null}
        {tab === 'queue' ? <QueuePanel /> : null}
        {tab === 'synthetic' ? <SyntheticPanel releases={releases} /> : null}
        {tab === 'sources' ? <SourceTools user={user} /> : null}
      </div>
    </div>
  );
}
