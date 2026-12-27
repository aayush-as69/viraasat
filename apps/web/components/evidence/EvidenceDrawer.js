'use client';
// Evidence drawer: shows exactly where a procedural statement comes from.
// Exported for other areas:
//   <EvidenceDrawer source={citationView} releaseId="..." why={localised} onClose={fn} />
//   <SourceList sources={result.sources} releaseId="..." why={localised} />  (buttons that open the drawer)
//   useEvidence() -> { open(source, why), drawer }  (render `drawer` once, call open from anywhere)
// It never invents a passage, a date or a reviewer: missing values read "not checked" / "not stated".
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format';
import Icon from '@/components/ui/Icon';
import './evidence.css';

const REVIEW_TONE = { approved: 'ok', sample: 'sample', suspended: 'danger', draft: 'warn', unreviewed: 'warn', review: 'warn', superseded: 'warn' };

function tOr(t, key, fallback) {
  const v = t(key);
  return v === key ? fallback : v;
}

function safeUrl(u) {
  if (!u || typeof u !== 'string') return null;
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null;
  } catch {
    return null;
  }
}

export default function EvidenceDrawer({ source, releaseId, why, onClose }) {
  const { t, pick, locale } = useI18n();
  const titleId = useId();
  const panel = useRef(null);
  const closeBtn = useRef(null);
  const opener = useRef(null);
  const [detail, setDetail] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const pushed = useRef(false);

  // Remember where the person was, so closing returns them there.
  useEffect(() => {
    opener.current = typeof document !== 'undefined' ? document.activeElement : null;
    const y = window.scrollY;
    closeBtn.current?.focus({ preventScroll: true });
    return () => {
      window.scrollTo({ top: y });
      if (opener.current && typeof opener.current.focus === 'function') opener.current.focus({ preventScroll: true });
    };
  }, []);

  // The phone's Back button closes the drawer instead of leaving the page.
  useEffect(() => {
    if (!pushed.current) {
      try {
        window.history.pushState({ ...(window.history.state || {}), viraasatDrawer: true }, '');
        pushed.current = true;
      } catch {
        pushed.current = false;
      }
    }
    const onPop = () => {
      pushed.current = false;
      onClose?.();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [onClose]);

  const close = useCallback(() => {
    if (pushed.current && window.history.state?.viraasatDrawer) {
      window.history.back(); // popstate calls onClose
    } else onClose?.();
  }, [onClose]);

  useEffect(() => {
    if (!source?.id || !releaseId) return;
    let alive = true;
    setLoadError(false);
    api(`/v1/evidence/${encodeURIComponent(releaseId)}/${encodeURIComponent(source.id)}`)
      .then((d) => alive && setDetail(d))
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, [source?.id, releaseId]);

  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== 'Tab' || !panel.current) return;
    const f = panel.current.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!source) return null;
  const c = { ...source, ...(detail?.citation || {}) };
  const url = safeUrl(c.url);
  const permission = detail?.citation?.passage_permission || (source.passage ? 'quoted' : 'original_explanation');
  const passage = permission === 'quoted' ? pick(c.passage) : '';
  const explanation = pick(c.explanation);
  const reviewState = c.review_state || 'unreviewed';
  const whyText = pick(why) || pick(source.why);

  return (
    <>
      <div className="drawer-backdrop" onClick={close} aria-hidden="true" />
      <div className="drawer evidence-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={panel} onKeyDown={onKey}>
        <div className="row evidence-head">
          <span className="evidence-kicker">
            <Icon name="sources" size={20} /> {t('claims.ev.kicker')}
          </span>
          <span className="topbar-spacer" />
          <button type="button" className="btn" ref={closeBtn} onClick={close}>
            {t('common.close')}
          </button>
        </div>
        <h2 id={titleId} className="evidence-title">
          {pick(c.title)}
        </h2>
        <div className="row" style={{ gap: 8 }}>
          {c.sample ? <span className="badge sample">{t('claims.ev.sample')}</span> : null}
          <span className={`badge ${REVIEW_TONE[reviewState] || ''}`}>{tOr(t, `claims.ev.review.${reviewState}`, reviewState)}</span>
        </div>
        {c.sample ? <p className="notice sample small">{t('claims.ev.sample_note')}</p> : null}

        <dl className="kv evidence-kv">
          <dt>{t('claims.ev.publisher')}</dt>
          <dd>{pick(c.publisher)}</dd>
          <dt>{t('claims.ev.locator')}</dt>
          <dd>{pick(c.locator) || t('claims.ev.not_stated')}</dd>
          <dt>{t('claims.ev.effective')}</dt>
          <dd>{c.effective_date ? formatDate(c.effective_date, locale) : t('claims.ev.not_stated')}</dd>
          <dt>{t('claims.ev.last_checked')}</dt>
          <dd>{c.last_checked ? formatDate(c.last_checked, locale) : t('claims.ev.not_checked')}</dd>
          <dt>{t('claims.ev.check_status')}</dt>
          <dd>{tOr(t, `claims.ev.check.${c.check_status}`, c.check_status || t('claims.ev.not_checked'))}</dd>
          {detail?.release ? (
            <>
              <dt>{t('claims.ev.release')}</dt>
              <dd>
                {detail.release.id} · {detail.release.version} · {tOr(t, `claims.ev.release_status.${detail.release.status}`, detail.release.status)}
              </dd>
            </>
          ) : null}
        </dl>

        <section aria-labelledby={`${titleId}-text`} className="evidence-text">
          {passage ? (
            <>
              <h3 id={`${titleId}-text`}>{t('claims.ev.passage')}</h3>
              <blockquote className="evidence-quote">{passage}</blockquote>
            </>
          ) : (
            <>
              <h3 id={`${titleId}-text`}>{t('claims.ev.explanation')}</h3>
              <p>{explanation || t('claims.ev.no_text')}</p>
              <p className="small muted">{t('claims.ev.explanation_note')}</p>
            </>
          )}
          {c.translation_note ? <p className="small muted">{t('claims.ev.translation')}: {pick(c.translation_note)}</p> : null}
          {locale !== 'en' && !c.translation_note && (passage || explanation) ? <p className="small muted">{t('claims.ev.translation_unreviewed')}</p> : null}
        </section>

        {whyText ? (
          <section className="evidence-why">
            <h3>{t('common.why')}</h3>
            <p>{whyText}</p>
          </section>
        ) : null}

        <div className="stack">
          {url ? (
            <a className="btn block" href={url} target="_blank" rel="noopener noreferrer">
              <Icon name="arrow" size={20} /> {t('claims.ev.open_official')}
            </a>
          ) : (
            <p className="small muted">{c.sample ? t('claims.ev.no_link_sample') : t('claims.ev.no_link')}</p>
          )}
          {url ? <p className="small muted">{t('claims.ev.link_note')}</p> : null}
          {loadError ? <p className="small muted">{t('claims.ev.detail_unavailable')}</p> : null}
        </div>
      </div>
    </>
  );
}

/** A list of sources, each a button that opens the drawer. */
export function SourceList({ sources = [], releaseId, why, compact = false }) {
  const { t, pick } = useI18n();
  const { open, drawer } = useEvidence(releaseId);
  if (!sources.length) return <p className="small muted">{t('claims.ev.none')}</p>;
  return (
    <>
      <ul className="list-plain source-list">
        {sources.map((s) => (
          <li key={s.id}>
            <button type="button" className={`source-btn ${compact ? 'compact' : ''}`} onClick={() => open(s, why)} aria-haspopup="dialog">
              <Icon name="sources" size={20} />
              <span>
                <strong>{pick(s.title)}</strong>
                <span className="small muted source-meta">
                  {pick(s.publisher)}
                  {s.locator ? ` · ${pick(s.locator)}` : ''}
                </span>
                <span className="row" style={{ gap: 6, marginTop: 4 }}>
                  {s.sample ? <span className="badge sample">{t('claims.ev.sample')}</span> : null}
                  {!s.last_checked ? <span className="badge">{t('claims.ev.not_checked')}</span> : null}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {drawer}
    </>
  );
}

/** Hook for opening the drawer from anywhere: render `drawer` once. */
export function useEvidence(releaseId) {
  const [current, setCurrent] = useState(null);
  const open = useCallback((source, why) => setCurrent({ source, why }), []);
  const close = useCallback(() => setCurrent(null), []);
  const drawer = current ? <EvidenceDrawer source={current.source} why={current.why} releaseId={releaseId} onClose={close} /> : null;
  return { open, close, drawer, current };
}

/** A single inline "See source" button. */
export function EvidenceButton({ source, releaseId, why, children }) {
  const { t } = useI18n();
  const { open, drawer } = useEvidence(releaseId);
  return (
    <>
      <button type="button" className="btn ghost evidence-inline" onClick={() => open(source, why)} aria-haspopup="dialog">
        <Icon name="sources" size={18} /> {children || t('claims.ev.see_source')}
      </button>
      {drawer}
    </>
  );
}
