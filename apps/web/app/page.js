'use client';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import Icon from '@/components/ui/Icon';

export default function Entry() {
  const { t } = useI18n();
  const { state } = useCase();
  return (
    <div className="narrow stack">
      <h1>{t('pages.entry.title')}</h1>
      <p className="muted">{t('pages.entry.lead')}</p>
      <ul className="list-plain">
        <li>
          <Link className="choice" href="/start">
            <Icon name="write" size={28} />
            <span>
              <strong>{t('pages.entry.start')}</strong>
              <br />
              <span className="small muted">{t('pages.entry.start_hint')}</span>
            </span>
          </Link>
        </li>
        <li>
          <Link className="choice" href={state.facts ? '/home' : '/resume'}>
            <Icon name="lock" size={28} />
            <span>
              <strong>{t('pages.entry.resume')}</strong>
              <br />
              <span className="small muted">{t('pages.entry.resume_hint')}</span>
            </span>
          </Link>
        </li>
        <li>
          <Link className="choice" href="/sample">
            <Icon name="people" size={28} />
            <span>
              <strong>{t('pages.entry.sample')}</strong>
              <br />
              <span className="small muted">{t('pages.entry.sample_hint')}</span>
            </span>
          </Link>
        </li>
      </ul>
      <div className="card quiet">
        <h2 className="small" style={{ fontSize: '1rem' }}>{t('pages.entry.private_title')}</h2>
        <p className="small" style={{ margin: 0 }}>{t('pages.entry.private_body')}</p>
      </div>
      <p className="small muted">{t('disclaimer.short')}</p>
    </div>
  );
}
