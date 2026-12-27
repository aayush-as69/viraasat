'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LOCALES, useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import Icon from './Icon';

export function Mark({ size = 30 }) {
  // Original mark: a doorway arch over a single line of continuity, with a brass point.
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#1d3328" />
      <path d="M9 24V14a7 7 0 0 1 14 0v10" fill="none" stroke="#dbe6d4" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M7 24h18" stroke="#dbe6d4" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="16" cy="14" r="2.4" fill="#c79a52" />
    </svg>
  );
}

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();
  return (
    <label className="row small" style={{ gap: 6, margin: 0, fontWeight: 400 }}>
      <span className="sr-only">{t('lang.label')}</span>
      <select value={locale} onChange={(e) => setLocale(e.target.value)} aria-label={t('lang.label')} style={{ width: 'auto', minHeight: 40 }}>
        {LOCALES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function SaveState() {
  const { t } = useI18n();
  const { state, online } = useCase();
  const key = !online ? 'state.offline' : state.save === 'device' ? 'state.saved_device' : state.save === 'workspace' ? 'state.saved_workspace' : 'state.saved_memory';
  return (
    <span className="status-line" role="status" aria-live="polite">
      <span className={`dot ${online ? '' : 'off'}`} aria-hidden="true" />
      <span className={online ? 'hide-narrow' : 'sr-only'}>{t(key)}</span>
    </span>
  );
}

/** Offline notice in words, on every screen width. The status line above announces it to screen readers. */
export function OfflineBanner() {
  const { t } = useI18n();
  const { online } = useCase();
  if (online) return null;
  return (
    <div className="offline-banner" aria-hidden="true">
      {t('state.offline')}
    </div>
  );
}

const NAV = [
  { href: '/home', key: 'nav.home', icon: 'home' },
  { href: '/claims', key: 'nav.claims', icon: 'claims' },
  { href: '/documents', key: 'nav.documents', icon: 'document' },
  { href: '/help', key: 'nav.help', icon: 'help' },
];

export function BottomNav() {
  const { t } = useI18n();
  const path = usePathname();
  return (
    <nav className="bottom-nav" aria-label="Main">
      {NAV.map((n) => {
        const current = path === n.href || path.startsWith(n.href + '/');
        return (
          <Link key={n.href} href={n.href} aria-current={current ? 'page' : undefined}>
            <Icon name={n.icon} size={22} />
            <span>{t(n.key)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function SampleBanner() {
  const { t } = useI18n();
  const { state } = useCase();
  if (state.mode !== 'sample' || !state.facts) return null;
  return (
    <div className="watermark-banner" role="note">
      {t('sample.banner')}
    </div>
  );
}

export function TopBar() {
  const { t } = useI18n();
  const { info } = useI18n();
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link href="/" className="wordmark" aria-label="Viraasat · विरासत">
          <Mark />
          <span>
            Viraasat <small>· विरासत</small>
          </span>
        </Link>
        <span className="topbar-spacer" />
        <div className="desktop-only">
          <BottomNav />
        </div>
        <SaveState />
        <LanguageSwitcher />
      </div>
      {info?.pilot ? (
        <div className="notice small" style={{ borderRadius: 0 }}>
          {t('lang.pilot_fallback')}
        </div>
      ) : null}
    </header>
  );
}

export function StatusBadge({ status }) {
  const { t } = useI18n();
  const tone = {
    supported_procedure: 'ok',
    needs_information: 'info',
    conflicting_evidence: 'warn',
    professional_review: 'warn',
    coverage_unavailable: '',
    unconfirmed_lead: '',
  }[status];
  return <span className={`badge ${tone || ''}`}>{t(`status.${status}`)}</span>;
}

export function ErrorNotice({ error, onRetry }) {
  const { t } = useI18n();
  if (!error) return null;
  const key =
    error.code === 'lost_connection' ? 'state.lost_connection'
      : error.status === 403 ? 'state.permission_denied'
        : error.code === 'missing_credentials' ? 'state.missing_provider'
          : error.code === 'invite_expired' ? 'state.expired_invite'
            : 'state.error';
  return (
    <div className="notice danger" role="alert">
      <p style={{ margin: 0 }}>{t(key)}</p>
      {error.hint ? <p className="small" style={{ margin: '4px 0 0' }}>{error.hint}</p> : null}
      {onRetry ? (
        <button type="button" className="btn" onClick={onRetry} style={{ marginTop: 8 }}>
          {t('common.retry')}
        </button>
      ) : null}
    </div>
  );
}

export function Loading() {
  const { t } = useI18n();
  return (
    <p role="status" aria-live="polite" className="muted">
      {t('common.loading')}
    </p>
  );
}

export function EmptyState({ children }) {
  const { t } = useI18n();
  return <p className="muted">{children || t('common.none_yet')}</p>;
}
