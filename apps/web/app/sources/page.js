'use client';
// The public source registry and what happened the last time each source was read.
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';

const RESULT = { read_summary: 'read_summary', partially_read: 'partially_read', inaccessible: 'inaccessible' };

export default function SourcesPage() {
  const { t, locale } = useI18n();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api('/v1/sources').then(setData).catch(() => setFailed(true));
  }, []);
  return (
    <article className="narrow stack info-page">
      <h1>{t('pages.sources.title')}</h1>
      <p className="muted">{t('pages.sources.lead')}</p>
      {failed ? <p className="notice error" role="alert">{t('pages.coverage.failed')}</p> : !data ? <p className="muted">{t('pages.coverage.loading')}</p> : null}
      <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
        {(data?.sources || []).map((s) => {
          const br = s.build_research;
          const res = RESULT[br?.result] || 'none';
          return (
            <li key={s.id} className="card coverage-row">
              <strong>{s.title}</strong>
              <span className="small muted">{s.publisher}</span>
              <span className={`badge ${res === 'inaccessible' || res === 'none' ? 'warn' : 'neutral'}`} style={{ justifySelf: 'start' }}>
                {t(`pages.sources.result.${res}`)}
                {br?.date ? ` ${t('pages.sources.on', { date: formatDate(br.date, locale) })}` : ''}
              </span>
              {s.url && /^https:\/\//.test(s.url) ? (
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="small" style={{ overflowWrap: 'anywhere' }}>
                  {t('pages.sources.open')}
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>
    </article>
  );
}
